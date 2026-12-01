#!/usr/bin/env python3
"""Mostra a chave dos dados (base64) para guardar como segredo WC_DATA_KEY no GitHub. Rode so no seu computador.

Uso:  python3 tools/chave_dados.py rmiyahara
Pede a senha do usuario admin. NAO cole a chave em chat, e-mail ou arquivo: so no campo "Secret" do GitHub.
Quem tem esta chave abre todos os arquivos cifrados de /data."""
import base64, getpass, json, sys
from pathlib import Path
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

u64 = base64.b64decode
D = json.load(open(Path(__file__).resolve().parent.parent / "data/users.json"))
u = next((x for x in D["users"] if x["login"] == (sys.argv[1] if len(sys.argv) > 1 else "").strip().lower() and x["role"] == "admin"), None)
if not u:
    sys.exit("Uso: python3 tools/chave_dados.py <usuario admin>")
kek = PBKDF2HMAC(hashes.SHA256(), 32, u64(u["salt"]), D["iter"]).derive(getpass.getpass("Senha: ").encode())
try:
    print(base64.b64encode(AESGCM(kek).decrypt(u64(u["iv"]), u64(u["key"]), None)).decode())
except Exception:
    sys.exit("Senha incorreta.")
