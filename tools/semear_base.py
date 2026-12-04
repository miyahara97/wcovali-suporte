#!/usr/bin/env python3
"""Uma vez so: base-roteirizacao.json da extensao -> data/roteirizacao.json cifrado (depois o site edita pela nuvem).
Uso: python tools/semear_base.py "J:/Meu Drive/FORECAST/4.0 - FERRAMENTAS/IMILE & WCOVALI v2.0.5/base-roteirizacao.json" rmiyahara
Pede a senha do usuario admin (mesma chave dos dados)."""
import base64, getpass, json, os, sys
from pathlib import Path
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

u64 = base64.b64decode
raiz = Path(__file__).resolve().parent.parent
D = json.load(open(raiz / "data/users.json"))
u = next(x for x in D["users"] if x["login"] == sys.argv[2].strip().lower() and x["role"] == "admin")
kek = PBKDF2HMAC(hashes.SHA256(), 32, u64(u["salt"]), D["iter"]).derive(getpass.getpass("Senha: ").encode())
raw = AESGCM(kek).decrypt(u64(u["iv"]), u64(u["key"]), None)
base = json.load(open(sys.argv[1], encoding="utf-8"))
os.environ["WC_DATA_KEY"] = base64.b64encode(raw).decode()
sys.path.insert(0, str(raiz / "tools"))
import forecast_calc  # noqa: E402
forecast_calc.gravar_base(raw, {"sellers": base["sellers"], "motoristas": base["motoristas"]})
print(len(base["sellers"]), "sellers e", len(base["motoristas"]), "motoristas cifrados em data/roteirizacao.json")
