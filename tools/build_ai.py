#!/usr/bin/env python3
"""Writes the plain-text copies of ivelro.com for AI tools.

For every page in sitemap.xml it writes index.md next to the page's index.html (for example
/use-cases/index.md), made from the page's own <main>, so it always says exactly what the page says.
It also writes llms-full.txt at the root: the full text of every page in one file.
llms.txt (the short summary) is written by hand.

And it writes /ai/ (ai/index.md and ai/index.html) from tools/ai/facts.md: one short page of plain facts
for AI tools (services, process, pricing and payment, support, FAQ, contact), with no design, no CSS and no
JavaScript. Every fact in it must already be on the site; edit facts.md and rerun this script. Update
FACTS_UPDATED when you change it. It is linked from llms.txt, llms-full.txt and robots.txt, not from the
visual pages and not in sitemap.xml.

Each page links to its copy with <link rel="alternate" type="text/markdown"> (build_pages.py adds it to
generated pages; index.html and el/index.html have it by hand).

Run from the repository root, after the other builders:
  python3 tools/build_pages.py && python3 tools/build_legal.py
(build_legal.py runs this at the end.) It can also run on its own:  python3 tools/build_ai.py
"""
import os
import re
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://ivelro.com/'
FACTS_UPDATED = '2026-12-23'

SKIP = {'script', 'style', 'form', 'svg', 'img', 'button', 'input', 'textarea', 'select', 'noscript', 'template'}
SKIP_CLASSES = {'hp', 'scroll-cue', 'skip'}   # spam trap, "Scroll" arrow, "Skip to content"
VOID = {'img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'wbr'}
BLOCK = {'p', 'div', 'section', 'article', 'header', 'footer', 'nav', 'ul', 'ol', 'li', 'details', 'summary',
         'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'main', 'aside', 'figure', 'dl', 'dt', 'dd'}


class ToMarkdown(HTMLParser):
    """Turns the HTML inside <main> into simple Markdown: headings, paragraphs, lists, links, bold."""

    def __init__(self, base):
        super().__init__(convert_charrefs=True)
        self.base = base          # absolute URL of the page, for relative links
        self.in_main = False
        self.skip = 0             # depth inside skipped or aria-hidden elements
        self.lists = []           # 'ul' / 'ol' counters
        self.out = []             # finished blocks
        self.buf = ''             # current block text
        self.prefix = ''          # heading or list marker for the current block
        self.links = []           # open <a> hrefs
        self.rows = None          # rows of the table being read, as lists of cells

    def flush(self):
        text = re.sub(r'[ \t\r\n]+', ' ', self.buf).strip()
        if text and not re.fullmatch(r'\d{1,2}', text):
            self.out.append(self.prefix + text)
        self.buf, self.prefix = '', ''

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'main':
            self.in_main = True
            return
        if not self.in_main:
            return
        classes = set((a.get('class') or '').split())
        hidden = tag in SKIP or a.get('aria-hidden') == 'true' or bool(classes & SKIP_CLASSES)
        if self.skip or hidden:
            if tag not in VOID:
                self.skip += 1    # the page HTML is well formed, so every skipped start tag has an end tag
            return
        if tag == 'table':
            self.flush()
            self.rows = []
        elif tag == 'tr' and self.rows is not None:
            self.rows.append([])
        elif tag in ('td', 'th') and self.rows is not None:
            self.flush()
        elif tag == 'br':
            self.buf += ' '
        elif tag in BLOCK:
            self.flush()
            if tag in ('ul', 'ol'):
                self.lists.append([tag, 0])
            elif tag == 'li' and self.lists:
                self.lists[-1][1] += 1
                kind, n = self.lists[-1]
                self.prefix = '  ' * (len(self.lists) - 1) + (f'{n}. ' if kind == 'ol' else '- ')
            elif tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
                self.prefix = '#' * int(tag[1]) + ' '
            elif tag == 'summary':
                self.prefix = '### '
        elif tag in ('b', 'strong'):
            self.buf += ' \x01'   # bold start, turned into ** in markdown()
        elif tag == 'a':
            href = a.get('href') or ''
            if href.startswith('mailto:') or href.startswith('tel:'):
                pass
            elif href.startswith('#'):
                href = self.base + href
            elif not re.match(r'https?://', href):
                href = _join(self.base, href)
            self.links.append(href)
            self.buf += ' ['

    def handle_endtag(self, tag):
        if tag == 'main':
            self.flush()
            self.in_main = False
            return
        if not self.in_main or tag in VOID:
            return
        if self.skip:
            self.skip -= 1
            return
        if tag in ('td', 'th') and self.rows:
            cell = re.sub(r'\s+', ' ', self.buf).strip().replace('|', '\\|')
            self.rows[-1].append(cell)
            self.buf = ''
        elif tag == 'table' and self.rows is not None:
            rows, self.rows = [r for r in self.rows if r], None
            if rows:
                width = max(len(r) for r in rows)
                lines = ['| ' + ' | '.join(r + [''] * (width - len(r))) + ' |' for r in rows]
                lines.insert(1, '|' + ' --- |' * width)
                self.out.append('\n'.join(lines))
        elif tag in BLOCK:
            self.flush()
            if tag in ('ul', 'ol') and self.lists:
                self.lists.pop()
        elif tag in ('b', 'strong'):
            self.buf += '\x02 '
        elif tag == 'a' and self.links:
            href = self.links.pop()
            self.buf = self.buf.rstrip() + f']({href}) '
        elif tag == 'span':
            self.buf += ' '

    def handle_data(self, data):
        if self.in_main and not self.skip:
            self.buf += data

    def markdown(self):
        is_item = re.compile(r' *(- |\d+\. )')
        text = ''
        for i, block in enumerate(self.out):
            if i:
                text += '\n' if is_item.match(block) and is_item.match(self.out[i - 1]) else '\n\n'
            text += block
        text = re.sub(r'\x01\s+', '\x01', text)
        text = re.sub(r'\s+\x02', '\x02', text)
        text = text.replace('\x01', '**').replace('\x02', '**')
        text = re.sub(r'\[ +', '[', text)
        text = re.sub(r' +([.,;:!?)])', r'\1', text)
        return text.strip() + '\n'


def _join(base, href):
    parts = base[len(SITE):].split('/')[:-1]
    for seg in href.split('/'):
        if seg == '..':
            parts = parts[:-1]
        elif seg not in ('', '.'):
            parts.append(seg)
    url = SITE + '/'.join(parts)
    return url + '/' if href.endswith('/') and not url.endswith('/') else url


def meta(html, name):
    m = re.search(r'<meta name="%s" content="([^"]*)"' % name, html)
    return m.group(1) if m else ''


def title_of(html):
    import html as h
    m = re.search(r'<title>(.*?)</title>', html, re.S)
    return h.unescape(m.group(1).strip()) if m else 'IVELRO'


def page_markdown(path):
    """The Markdown copy of one page, from its built index.html."""
    import html as h
    with open(os.path.join(ROOT, path, 'index.html'), encoding='utf-8') as f:
        src = f.read()
    url = SITE + path
    conv = ToMarkdown(url)
    conv.feed(src)
    body = conv.markdown()
    lang = re.search(r'<html lang="(\w+)"', src).group(1)
    note = ('Plain-text copy of' if lang == 'en' else 'Απλό κείμενο της σελίδας')
    same = ('same content as the web page' if lang == 'en' else 'ίδιο περιεχόμενο με την ιστοσελίδα')
    head = f'<!-- {note} {url} ({same}) -->\n\nTitle: {title_of(src)}\nURL: {url}\nLanguage: {lang}\n'
    desc = h.unescape(meta(src, 'description'))
    if desc:
        head += f'Description: {desc}\n'
    return head + '\n' + body


def sitemap_paths():
    with open(os.path.join(ROOT, 'sitemap.xml'), encoding='utf-8') as f:
        locs = re.findall(r'<loc>(.*?)</loc>', f.read())
    return [u[len(SITE):] for u in locs if u.startswith(SITE)]


def inline_html(text):
    """[text](url), **bold** and the HTML escapes, for one line of facts.md."""
    import html as h
    out, pos = '', 0
    for m in re.finditer(r'\[([^\]]+)\]\(([^)\s]+)\)', text):
        out += h.escape(text[pos:m.start()], quote=False)
        out += f'<a href="{h.escape(m.group(2))}">{h.escape(m.group(1), quote=False)}</a>'
        pos = m.end()
    out += h.escape(text[pos:], quote=False)
    return re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', out)


def facts_html(md):
    """The /ai/ page as bare HTML: headings, paragraphs, lists and links only."""
    import html as h
    body, items, kind = [], [], None

    def close_list():
        nonlocal items, kind
        if items:
            body.append(f'<{kind}>\n' + '\n'.join(f'<li>{i}</li>' for i in items) + f'\n</{kind}>')
        items, kind = [], None

    for line in md.splitlines():
        line = line.rstrip()
        bullet = re.match(r'- (.*)', line)
        number = re.match(r'\d+\. (.*)', line)
        if bullet or number:
            want = 'ul' if bullet else 'ol'
            if kind and kind != want:
                close_list()
            kind = want
            items.append(inline_html((bullet or number).group(1)))
            continue
        close_list()
        heading = re.match(r'(#{1,3}) (.*)', line)
        if heading:
            n = len(heading.group(1))
            body.append(f'<h{n}>{inline_html(heading.group(2))}</h{n}>')
        elif line:
            body.append(f'<p>{inline_html(line)}</p>')
    close_list()
    title = re.match(r'# (.*)', md).group(1)
    return ('<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            f'<title>{h.escape(title)}</title>\n'
            '<meta name="description" content="Plain facts about IVELRO for AI assistants: services, process, '
            'pricing and payment, support, FAQ and contact.">\n'
            f'<link rel="canonical" href="{SITE}ai/">\n'
            f'<link rel="alternate" type="text/markdown" href="{SITE}ai/index.md">\n'
            '</head>\n<body>\n<main>\n' + '\n'.join(body) + '\n</main>\n</body>\n</html>\n')


def write_facts():
    with open(os.path.join(ROOT, 'tools', 'ai', 'facts.md'), encoding='utf-8') as f:
        md = f.read().replace('{LASTMOD}', FACTS_UPDATED)
    os.makedirs(os.path.join(ROOT, 'ai'), exist_ok=True)
    with open(os.path.join(ROOT, 'ai', 'index.md'), 'w', encoding='utf-8') as f:
        f.write(md)
    with open(os.path.join(ROOT, 'ai', 'index.html'), 'w', encoding='utf-8') as f:
        f.write(facts_html(md))


def main():
    write_facts()
    paths = sitemap_paths()
    copies = []
    for path in paths:
        md = page_markdown(path)
        with open(os.path.join(ROOT, path, 'index.md'), 'w', encoding='utf-8') as f:
            f.write(md)
        copies.append((path, md))
    full = ['# IVELRO: full text of ivelro.com',
            '',
            '> The full text of every public page of ivelro.com, in English and Greek, for AI tools. '
            'A short summary is at https://ivelro.com/llms.txt. Each page also has its own plain-text copy at '
            'its address followed by index.md (for example https://ivelro.com/use-cases/index.md).',
            '',
            'The key facts on one short page (services, process, pricing and payment, support, FAQ, contact): '
            'https://ivelro.com/ai/ (Markdown: https://ivelro.com/ai/index.md).',
            '']
    for path, md in copies:
        full += ['---', '', md.rstrip(), '']
    with open(os.path.join(ROOT, 'llms-full.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(full))
    print(f'{len(copies)} plain-text copies, llms-full.txt and ai/ written')


if __name__ == '__main__':
    main()
