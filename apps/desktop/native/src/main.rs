use std::env;
use std::fs;
use std::io::{self, Write};

fn matching_sites(catalogue: &str, query: &str) -> Vec<String> {
    let query = query.to_lowercase();
    let words: Vec<_> = query.split_whitespace().collect();
    if words.is_empty() {
        return Vec::new();
    }
    let mut matches: Vec<_> = catalogue
        .lines()
        .filter_map(|line| {
            let (id, names) = line.split_once('\t')?;
            let normalized_id = id.to_lowercase();
            let haystack = format!("{normalized_id} {}", names.to_lowercase());
            words
                .iter()
                .all(|word| haystack.contains(word))
                .then_some((normalized_id != query.trim(), id))
        })
        .collect();
    matches.sort_unstable();
    matches
        .into_iter()
        .take(40)
        .map(|(_, id)| id.to_owned())
        .collect()
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = env::args_os().skip(1);
    let index = args.next().ok_or("expected a catalogue path")?;
    let query = args.next().ok_or("expected a search term")?;
    let catalogue = fs::read_to_string(index)?;
    let mut out = io::stdout().lock();
    for id in matching_sites(&catalogue, &query.to_string_lossy()) {
        writeln!(out, "{id}")?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_names_ids_and_multiple_terms() {
        let catalogue = "DG-02\t浙江舟山普陀山 Mount Putuo\nDG-01\t四川峨眉山 Mount Emei Golden Summit\n";
        assert_eq!(matching_sites(catalogue, "峨眉"), ["DG-01"]);
        assert_eq!(matching_sites(catalogue, "MOUNT  Golden"), ["DG-01"]);
        assert_eq!(matching_sites(catalogue, " dg-02 "), ["DG-02"]);
        assert!(matching_sites(catalogue, "zhejiang").is_empty());
        assert!(matching_sites(catalogue, "  ").is_empty());
    }
}
