"""Source-linked textual view of a verified structured TEI model (private intake)."""
import codecs
import hashlib
import unicodedata
from xml.parsers import expat

from structured_reader import TEI, CB, XML, Rejected, verify

LANG = '{' + XML + '}lang'
XML_ID = '{' + XML + '}id'
BLOCKS = {
    TEI: {'front', 'body', 'back', 'div', 'p', 'ab', 'head', 'lg', 'l', 'table', 'row', 'cell', 'note',
          'app', 'lem', 'rdg', 'choice', 'orig', 'reg', 'sic', 'corr', 'abbr', 'expan', 'item'},
    CB: {'tt', 't', 'juan', 'div'},
}
# A slot in an explicitly marked term, glyph reference or editorial alternative
# is transcribed literally, even when its letters could be canonically composed.
LITERAL = {'term', 'g', 'app', 'choice'}
RULES = {
    'xml-source-v1': 'Decode by XML encoding rules. XML parsing expands ordinary references and normalizes literal line endings. Keep the original bytes as the authority for their spelling.',
    'tei-block-v1': 'Keep XML sibling order and nested structural blocks; a child tail belongs to its parent context. Each slot points to its original parsed text or tail.',
    'xml-lang-v1': 'Carry the nearest explicit xml:lang. An empty declaration resets it. Untagged language is unknown; no language is inferred from the script.',
    'latin-nfc-v1': 'Canonically compose a Latin letter and its combining marks within one XML slot; record each changed source/output code-point range.',
    'literal-v1': 'Preserve remaining code points and whitespace. Keep marked terms, glyphs and editorial alternatives verbatim. Apply no compatibility, simplified/traditional, translation or terminology mapping.',
}


def xml_profile(raw):
    """Read the XML declaration and inherited root language using the XML parser itself."""
    if len(raw) > 32_000_000:
        raise Rejected('XML_DECLARATION_OR_SIZE')
    parser = expat.ParserCreate(namespace_separator='}')
    metadata = {'xmlVersion': '1.0', 'declaredEncoding': None}

    def declaration(version, encoding, standalone):
        metadata.update(xmlVersion=version, declaredEncoding=encoding)

    class RootFound(Exception):
        pass

    def root_element(name, attrs):
        metadata['rootLanguage'] = attrs.get(XML + '}lang')
        raise RootFound()

    def reject_doctype(*args):
        raise Rejected('XML_DECLARATION_OR_SIZE')

    parser.XmlDeclHandler = declaration
    parser.StartElementHandler = root_element
    parser.StartDoctypeDeclHandler = reject_doctype
    try:
        parser.Parse(raw, True)
    except RootFound:
        pass
    if metadata['xmlVersion'] != '1.0':
        raise Rejected('NORMALIZATION_XML_VERSION')
    bom = None
    if raw.startswith(codecs.BOM_UTF8):
        encoding, bom = 'utf-8', 'utf-8'
    elif raw.startswith(codecs.BOM_UTF16_LE) or raw.startswith(b'<\x00'):
        encoding = 'utf-16-le'
        if raw.startswith(codecs.BOM_UTF16_LE):
            bom = encoding
    elif raw.startswith(codecs.BOM_UTF16_BE) or raw.startswith(b'\x00<'):
        encoding = 'utf-16-be'
        if raw.startswith(codecs.BOM_UTF16_BE):
            bom = encoding
    else:
        encoding = codecs.lookup(metadata['declaredEncoding'] or 'utf-8').name
    if metadata['declaredEncoding']:
        declared = codecs.lookup(metadata['declaredEncoding']).name
        if declared != encoding and not (declared == 'utf-16' and encoding in ('utf-16-le', 'utf-16-be')):
            raise Rejected('NORMALIZATION_ENCODING_CONFLICT')
    return {**metadata, 'encoding': encoding, 'bom': bom}


def sha(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def latin_composition(value):
    """Whole combining sequences stay in their source slot. Never normalize a CJK compatibility glyph."""
    changes, parts = [], []
    cursor = last = output_pos = 0
    while cursor < len(value):
        start = cursor
        cursor += 1
        if not unicodedata.name(value[start], '').startswith('LATIN '):
            continue
        while cursor < len(value) and unicodedata.combining(value[cursor]):
            cursor += 1
        if cursor == start + 1:
            continue
        source = value[start:cursor]
        normalized = unicodedata.normalize('NFC', source)
        if source == normalized:
            continue
        parts.extend((value[last:start], normalized))
        output_pos += start - last
        changes.append({'rule': 'latin-nfc-v1', 'sourceRange': [start, cursor],
                        'outputRange': [output_pos, output_pos + len(normalized)],
                        'before': source, 'after': normalized})
        output_pos += len(normalized)
        last = cursor
    if not changes:
        return value, changes
    parts.append(value[last:])
    return ''.join(parts), changes


def build_view(model, profile):
    """Called after structured_reader.verify and before the intake permission recheck."""
    blocks, slots = [], []

    def slot(atom, block, language, language_path, literal):
        if atom is None:
            return
        original = atom['value']
        value, changes = (original, []) if literal else latin_composition(original)
        slots.append({'sourcePath': atom['path'], 'blockPath': block, 'sourceJuan': atom['sourceJuan'],
                      'precedingSourceLb': atom['precedingSourceLb'], 'sourceSha256': atom['sha256'],
                      'language': language or None, 'languageDeclaredAt': language_path,
                      'text': value, 'textSha256': sha(value), 'changes': changes})

    def walk(node, block, language, language_path, literal):
        ns, name = node['qname'][1:].split('}', 1)
        path, attrs = node['path'], node['attributes']
        if LANG in attrs:
            language, language_path = attrs[LANG], path
        if node is model['text'] or name in BLOCKS.get(ns, ()):
            blocks.append({'path': path, 'parentBlock': block, 'qname': node['qname'],
                           'xmlId': attrs.get(XML_ID), 'language': language or None})
            block = path
        literal = literal or (ns == TEI and name in LITERAL)
        slot(node['text'], block, language, language_path, literal)
        for child in node['children']:
            walk(child, block, language, language_path, literal)
            slot(child['tail'], block, language, language_path, literal)

    lang = profile['rootLanguage']
    walk(model['text'], None, lang, '/TEI' if lang is not None else None, False)
    return {'schema': 'dharmagate-normalized-tei-v1', 'unit': model['unit'],
            'sourceSha256': model['sourceSha256'], 'xml': profile, 'unicodeVersion': unicodedata.unidata_version,
            'rulebook': dict(RULES), 'rangeUnit': 'Unicode code points within parsed XML slots',
            'blocks': blocks, 'slots': slots}


def verify_view(raw, model, view):
    """Re-verify a saved derivative against exact input bytes and the current, named rulebook."""
    profile = xml_profile(raw)
    verify(raw, model)
    if view != build_view(model, profile):
        raise Rejected('NORMALIZED_VIEW_MISMATCH')
    return {'sourceSha256': model['sourceSha256'], 'blocks': len(view['blocks']),
            'slots': len(view['slots']), 'loggedChanges': sum(len(s['changes']) for s in view['slots'])}
