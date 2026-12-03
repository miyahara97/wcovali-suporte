import datetime as dt, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from gerar_totais import totais
L = [("2026-10", [(31, "c", "s", "n", "o", 99, None)]),
     ("2026-11", [(2, "c", "s", "n", "o", 10, None), (2, "c", "s2", "n", "Ana", 5, None)]),
     ("2026-12", [(1, "c", "s", "n", "o", 4, None), (1, "c", "s", "n", "CWL - Ana", 2, None), (9, "c", "s", "n", "o", 7, None)])]
t = totais(L, dt.date(2026, 12, 3))
assert t["pacotes"] == 21 and t["receita"] == 10.5 and t["por_dia"] == {"2026-11-02": 15, "2026-12-01": 6}
assert t["motoristas"] == {"Ana": {"2026-11-02": 5}, "WCL - Ana": {"2026-12-01": 2}, "o": {"2026-11-02": 10, "2026-12-01": 4}}, t["motoristas"]
print("ok")
