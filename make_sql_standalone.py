"""Отдельная ссылка на SQL-тренажёр: /sql/ = sql.html без кнопки «Все тренажёры».
Запускать после каждой правки sql.html:  python3 make_sql_standalone.py"""
import re
s = open('sql.html', encoding='utf-8').read()
n0 = len(s)
s, a = re.subn(r'<style id="allt">.*?</style>\n?', '', s, count=1, flags=re.S)
s, b = re.subn(r'\s*<a class="allt" href="index.html">.*?</a>', '', s, count=1, flags=re.S)
s, c = re.subn(r'<script src="sync.js"></script>', '<script src="../sync.js" data-key="sql1"></script>', s, count=1)
s, d = re.subn(r'<title>[^<]*</title>', '<title>SQL для тестировщика — тренажёр</title>', s, count=1)
assert (a, b, c, d) == (1, 1, 1, 1), (a, b, c, d)
open('sql/index.html', 'w', encoding='utf-8').write(s)
print('sql/index.html обновлён')
