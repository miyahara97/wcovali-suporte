#!/usr/bin/env python3
"""Uma vez so: base-roteirizacao.json da extensao -> data/roteirizacao.json cifrado (depois o site edita pela nuvem).
Uso: python tools/semear_base.py "J:/Meu Drive/FORECAST/4.0 - FERRAMENTAS/IMILE & WCOVALI v2.0.5/base-roteirizacao.json"
A chave dos dados vem do portal publicado (data/aberto.json, portal sem senha); sem ela, pede a senha de um admin."""
import base64, getpass, json, sys, urllib.request
from pathlib import Path

raiz = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(raiz / "tools"))
import forecast_calc  # noqa: E402

try:
    with urllib.request.urlopen("https://miyahara97.github.io/wcovali-suporte/data/aberto.json", timeout=30) as r:
        raw = base64.b64decode(json.load(r)["chave"])
except Exception:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    u64 = base64.b64decode
    D = json.load(open(raiz / "data/users.json"))
    u = next(x for x in D["users"] if x["login"] == input("Usuario admin: ").strip().lower() and x["role"] == "admin")
    kek = PBKDF2HMAC(hashes.SHA256(), 32, u64(u["salt"]), D["iter"]).derive(getpass.getpass("Senha: ").encode())
    try:
        raw = AESGCM(kek).decrypt(u64(u["iv"]), u64(u["key"]), None)
    except Exception:
        sys.exit("Senha incorreta.")
if len(raw) != 32:
    sys.exit("Chave dos dados invalida.")
base = json.load(open(sys.argv[1], encoding="utf-8"))
forecast_calc.gravar_base(raw, {"sellers": base["sellers"], "motoristas": base["motoristas"]})
print(len(base["sellers"]), "sellers e", len(base["motoristas"]), "motoristas cifrados em data/roteirizacao.json")
