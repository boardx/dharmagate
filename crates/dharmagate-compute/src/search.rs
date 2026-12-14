use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchDocument {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub subtitle: String,
    pub url: String,
    pub tags: String,
    pub summary: String,
    #[serde(default)]
    pub embedding: Vec<f32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchHit {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub subtitle: String,
    pub url: String,
    pub summary: String,
    pub score: f64,
    pub bm25_score: f64,
    pub vector_score: f64,
}

/// Tokenizes mixed CJK (unigrams + bigrams) and Latin/numeric words for high-recall Buddhist text search.
pub fn tokenize(text: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut latin = String::new();
    let mut cjk_run: Vec<char> = Vec::new();

    let flush_latin = |buf: &mut String, out: &mut Vec<String>| {
        if !buf.is_empty() {
            out.push(buf.to_lowercase());
            buf.clear();
        }
    };
    let flush_cjk = |run: &mut Vec<char>, out: &mut Vec<String>| {
        if run.is_empty() {
            return;
        }
        for &c in run.iter() {
            out.push(c.to_string());
        }
        for w in run.windows(2) {
            out.push(format!("{}{}", w[0], w[1]));
        }
        run.clear();
    };

    for ch in text.chars() {
        if ch.is_ascii_alphanumeric() || ch == '-' {
            flush_cjk(&mut cjk_run, &mut tokens);
            latin.push(ch);
        } else if ('\u{4E00}'..='\u{9FFF}').contains(&ch) || ('\u{3400}'..='\u{4DBF}').contains(&ch) {
            flush_latin(&mut latin, &mut tokens);
            cjk_run.push(ch);
        } else {
            flush_latin(&mut latin, &mut tokens);
            flush_cjk(&mut cjk_run, &mut tokens);
        }
    }
    flush_latin(&mut latin, &mut tokens);
    flush_cjk(&mut cjk_run, &mut tokens);
    tokens
}

pub fn cosine_similarity(a: &[f32], b: &[f32]) -> f64 {
    if a.is_empty() || a.len() != b.len() {
        return 0.0;
    }
    let mut dot = 0.0_f64;
    let mut na = 0.0_f64;
    let mut nb = 0.0_f64;
    for (x, y) in a.iter().zip(b.iter()) {
        let xf = *x as f64;
        let yf = *y as f64;
        dot += xf * yf;
        na += xf * xf;
        nb += yf * yf;
    }
    if na == 0.0 || nb == 0.0 {
        0.0
    } else {
        dot / (na.sqrt() * nb.sqrt())
    }
}

/// Hybrid BM25 + optional Vector Cosine + Reciprocal Rank Fusion (RRF, k=60) search engine.
pub struct HybridSearchIndex {
    docs: Vec<SearchDocument>,
    doc_tf: Vec<HashMap<String, usize>>,
    doc_len: Vec<usize>,
    df: HashMap<String, usize>,
    avg_dl: f64,
}

impl HybridSearchIndex {
    pub fn build(docs: Vec<SearchDocument>) -> Self {
        let mut doc_tf = Vec::with_capacity(docs.len());
        let mut doc_len = Vec::with_capacity(docs.len());
        let mut df: HashMap<String, usize> = HashMap::new();
        let mut total_len = 0usize;

        for doc in &docs {
            // Boost title & id weight by repeating title once in lexical bag
            let combined = format!(
                "{} {} {} {} {} {}",
                doc.title, doc.title, doc.id, doc.subtitle, doc.tags, doc.summary
            );
            let toks = tokenize(&combined);
            let len = toks.len();
            total_len += len;
            let mut tf: HashMap<String, usize> = HashMap::new();
            let mut seen: HashSet<String> = HashSet::new();
            for t in toks {
                *tf.entry(t.clone()).or_insert(0) += 1;
                if seen.insert(t.clone()) {
                    *df.entry(t).or_insert(0) += 1;
                }
            }
            doc_tf.push(tf);
            doc_len.push(len);
        }

        let avg_dl = if docs.is_empty() {
            1.0
        } else {
            (total_len as f64 / docs.len() as f64).max(1.0)
        };

        Self {
            docs,
            doc_tf,
            doc_len,
            df,
            avg_dl,
        }
    }

    pub fn len(&self) -> usize {
        self.docs.len()
    }

    pub fn is_empty(&self) -> bool {
        self.docs.is_empty()
    }

    pub fn search(
        &self,
        query: &str,
        kind_filter: Option<&str>,
        query_embedding: Option<&[f32]>,
        limit: usize,
    ) -> Vec<SearchHit> {
        let q_tokens = tokenize(query);
        let q_lower = query.trim().to_lowercase();
        let n_docs = self.docs.len() as f64;
        let k1 = 1.5_f64;
        let b = 0.75_f64;

        let mut bm25_ranked: Vec<(usize, f64)> = Vec::new();
        let mut vec_ranked: Vec<(usize, f64)> = Vec::new();

        for (i, doc) in self.docs.iter().enumerate() {
            if let Some(k) = kind_filter {
                if !k.is_empty() && doc.kind != k {
                    continue;
                }
            }
            if q_lower.is_empty() {
                bm25_ranked.push((i, 1.0));
                continue;
            }
            let dl = self.doc_len[i] as f64;
            let mut score = 0.0_f64;
            for qt in &q_tokens {
                if let Some(&tf_val) = self.doc_tf[i].get(qt) {
                    let df_val = *self.df.get(qt).unwrap_or(&1) as f64;
                    let idf = ((n_docs - df_val + 0.5) / (df_val + 0.5) + 1.0).ln();
                    let tf = tf_val as f64;
                    score += idf * (tf * (k1 + 1.0)) / (tf + k1 * (1.0 - b + b * dl / self.avg_dl));
                }
            }
            // Exact phrase/title bonus
            if doc.title.to_lowercase().contains(&q_lower) || doc.id.to_lowercase() == q_lower {
                score += 6.0;
            }
            if score > 0.0 {
                bm25_ranked.push((i, score));
            }
            if let Some(q_emb) = query_embedding {
                let vs = cosine_similarity(q_emb, &doc.embedding);
                if vs > 0.05 {
                    vec_ranked.push((i, vs));
                }
            }
        }

        bm25_ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        vec_ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

        let rrf_k = 60.0_f64;
        let mut rrf_scores: HashMap<usize, (f64, f64, f64)> = HashMap::new();
        for (rank, (idx, bm25)) in bm25_ranked.iter().enumerate() {
            let entry = rrf_scores.entry(*idx).or_insert((0.0, 0.0, 0.0));
            entry.0 += 1.0 / (rrf_k + (rank as f64) + 1.0);
            entry.1 = *bm25;
        }
        for (rank, (idx, vs)) in vec_ranked.iter().enumerate() {
            let entry = rrf_scores.entry(*idx).or_insert((0.0, 0.0, 0.0));
            entry.0 += 1.0 / (rrf_k + (rank as f64) + 1.0);
            entry.2 = *vs;
        }

        let mut merged: Vec<(usize, f64, f64, f64)> = rrf_scores
            .into_iter()
            .map(|(i, (rrf, bm25, vs))| (i, rrf, bm25, vs))
            .collect();
        merged.sort_by(|a, b| {
            b.1.partial_cmp(&a.1)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal))
        });

        merged
            .into_iter()
            .take(limit.max(1))
            .map(|(i, rrf, bm25, vs)| {
                let d = &self.docs[i];
                SearchHit {
                    id: d.id.clone(),
                    kind: d.kind.clone(),
                    title: d.title.clone(),
                    subtitle: d.subtitle.clone(),
                    url: d.url.clone(),
                    summary: d.summary.clone(),
                    score: rrf,
                    bm25_score: bm25,
                    vector_score: vs,
                }
            })
            .collect()
    }
}
