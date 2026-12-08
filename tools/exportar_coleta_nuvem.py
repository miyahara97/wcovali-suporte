"""Robo de exportacao na nuvem (GitHub Actions): iMile (Scan Query > Pickup, estacao DS FM WCL) -> data/coleta-AAAA-MM.json cifrado.

Derivado de "PY - EXPORTAR COLETADO WCL.py" (mesma API e mesma estrategia, que ja funcionam no PC), com estas diferencas:
  - login e senha vem das variaveis IMILE_LOGIN e IMILE_SENHA (segredos do GitHub), nunca do codigo;
  - Chrome sem janela (headless) e perfil temporario, em Linux;
  - em vez de XLSX + parquet no Drive, atualiza os arquivos mensais cifrados (tools/coleta_io.py) com a chave WC_DATA_KEY.

Uso:
    python tools/exportar_coleta_nuvem.py                          # ontem e hoje
    python tools/exportar_coleta_nuvem.py --inicio 01/11/2026      # reconstroi desde outra data
Saida: pasta definida em WC_SAIDA (padrao: data).
"""
import argparse
import base64
import gzip
import hashlib
import http.client
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import zlib
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

if os.name == "nt":
    import winreg

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coleta_io  # noqa: E402
import performance  # noqa: E402

for _fluxo in (sys.stdout, sys.stderr):
    if hasattr(_fluxo, "reconfigure"):
        _fluxo.reconfigure(errors="replace")

for _modulo, _pacote in (("websocket", "websocket-client"), ("cryptography", "cryptography")):
    if importlib.util.find_spec(_modulo) is None:
        sys.exit(f'ERRO: falta o pacote {_pacote}. Rode: "{sys.executable}" -m pip install {_pacote}')
import websocket  # noqa: E402

if not hasattr(websocket, "create_connection"):
    sys.exit(f'ERRO: pacote "websocket" errado. Rode: "{sys.executable}" -m pip uninstall -y websocket && "{sys.executable}" -m pip install websocket-client')

# ---------------------------------------------------------------- configuracao
IMILE_LOGIN = os.environ.get("IMILE_LOGIN", "")
IMILE_SENHA = os.environ.get("IMILE_SENHA", "")
REGIAO_ESPERADA = "DS FM WCL"

CHROME_DEBUG_PORT = 9223  # 9222 e do perfil do NOR no script principal
CHROME_PROFILE_PATH = os.path.join(tempfile.gettempdir(), "ChromeProfile_WCL")

PASTA_SAIDA = Path(os.environ.get("WC_SAIDA", "data"))

IMILE_LOGIN_URL = "https://ds-login.imile.com"
LOGIN_MARCADOR = "ds-login"
IMILE_HOST_MARCADOR = "//ds.imile.com/"
SCAN_QUERY_URL = "https://ds.imile.com/#/DSOperation/ScanManagement/ScanQuery?listType=Pickup"
SCAN_QUERY_MARCADOR = "ScanQuery"
SCAN_QUERY_API = "/lm/express/report/v1/biz/receive/query"
CENTRAL_QUERY_API = "/saastms/v1/biz/waybillInfo/searchWaybill"
RESULT_CODE_LOTE_GRANDE = "22188"
CENTRAL_TIMEOUT_SEG = 120
CENTRAL_LOTE_VAZIO_SUSPEITO = 50
CAMPOS_CENTRAL = ("problemType", "problemReason", "lastProblemDate", "customerDeclaredValue", "receiveStation", "pickUpUserName")
SELETOR_REGIAO = "div.ProTopbar-ActionItem-text"
XPATH_USUARIO = '//input[@placeholder="Please enter username" or @placeholder="请输入用户名"]'
XPATH_SENHA = '//input[@placeholder="Please enter password" or @placeholder="请输入密码"]'
TEXTOS_BOTAO_LOGIN = ("Login", "登录")
TEXTOS_BOTAO_QUERY = ("query", "consultar", "查询")

SHOW_COUNT = 1000  # iMile recusa >1000 (resultCode 41110)
MAX_TENTATIVAS_API = 4
ESPERA_BASE_RETENTATIVA_SEG = 2
ESPERA_MAX_RETENTATIVA_SEG = 15
RESULT_CODE_SISTEMA_OCUPADO = "44882"
HTTP_TRANSITORIOS = {408, 425, 429, 500, 502, 503, 504}
HTTP_AUTENTICACAO = {401, 403}
MAX_RODADAS_PAGINACAO = 3
FETCH_TIMEOUT_SEG = 240
CDP_TIMEOUT_SEG = 30
CDP_MARGEM_FETCH_SEG = 30
PAGE_LOAD_TIMEOUT_SEG = 60
POLL_SEG = 0.1
ESPERA_CHROME_SEG = 20
ESPERA_ESTADO_SEG = 15
ESPERA_REGIAO_SEG = 15
ESPERA_HEADERS_SEG = 15
ESPERA_LOGIN_SEG = 45
ESPERA_ELEMENTO_SEG = 15
MAX_TENTATIVAS_CAPTURA = 8
MAX_CLIQUES_QUERY = 4
REINTENTO_CLIQUE_SEG = 3
ESPERA_EXTRA_SEG = 2
ESPERA_CAPTURA_SEG = 15
ESPERA_TELA_SEG = 10
ESPERA_TELA_ROTA_SEG = 6
ESPERA_TELA_MENU_SEG = 5
ESPERA_TELA_RELOAD_SEG = 15
MENU_SCAN = ("scan management|scan|扫描管理", "scan query|扫描查询")
OCIOSA_SEG = 0.8
ESPERA_OCIOSA_MAX_SEG = 5
HEADERS_IGNORADOS = {"content-length", "host", "cookie", "origin", "referer", "accept-encoding", "connection", "content-type"}
MAX_LINHAS_XLSX = 1048575

COLUNAS = [
    ("waybillNo", "Waybill No."),
    ("scanDate", "Scan Time"),
    ("clientCode", "Client Code"),
    ("clientName", "Client Name"),
    ("sellerId", "Seller ID"),
    ("sellerName", "Seller Name"),
    ("scanStation", "Scan Station"),
    ("operator", "Operator"),
]
COLUNAS_TEXTO = {"waybillNo", "sellerId", "clientCode"}
CHAVES = tuple(c for c, _ in COLUNAS)
TITULOS = tuple(t for _, t in COLUNAS)
IDX_STATION = CHAVES.index("scanStation")


_AUTH = re.compile(r"^(authorization|.*token.*|x-.*|lang|.*tenant.*|(?!user-agent).*user.*)$", re.I)
_OCULTAR = os.environ.get("GITHUB_ACTIONS") == "true" and not os.environ.get("WC_LOG_DETALHADO")
_VOLUME = re.compile(r"registros|waybill|passou do limite|total|pagina|sem coleta|estacoes inesperadas|Validacao", re.I)


def log(msg):
    msg = str(msg)
    if _OCULTAR and _VOLUME.search(msg):
        msg = re.sub(r"\d+", "#", msg)  # numeros de volume nao vao para o log publico
    print(f"{datetime.now():%H:%M:%S} | {msg}", flush=True)


class Erro(RuntimeError):
    pass


class CDPErro(Erro):
    pass


class CDPTimeout(Erro):
    pass


class ApiTransitoria(Erro):
    pass


class ApiAutenticacao(Erro):
    pass


class ApiLoteGrande(Erro):
    pass


# ---------------------------------------------------------------- Chrome / CDP
_HTTP_LOCAL = urllib.request.build_opener(urllib.request.ProxyHandler({}))
_DEVTOOLS_URL = f"http://127.0.0.1:{CHROME_DEBUG_PORT}"


def _devtools(caminho, metodo="GET", timeout=3.0):
    req = urllib.request.Request(_DEVTOOLS_URL + caminho, method=metodo)
    try:
        with _HTTP_LOCAL.open(req, timeout=timeout) as r:
            return r.read()
    except (OSError, http.client.HTTPException) as exc:
        raise Erro(f"Chrome nao respondeu em {caminho}: {exc}") from exc


def _devtools_json(caminho, metodo="GET"):
    bruto = _devtools(caminho, metodo)
    try:
        return json.loads(bruto)
    except ValueError as exc:
        raise Erro(f"Resposta invalida do Chrome em {caminho}: {bruto[:200]!r}") from exc


def _chrome_ativo():
    try:
        _devtools("/json/version", timeout=1.0)
    except Erro:
        return False
    return True


def _detectar_chrome_exe():
    candidatos = [
        os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LocalAppData%\Google\Chrome\Application\chrome.exe"),
    ]
    if os.name == "nt":
        for raiz in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            try:
                with winreg.OpenKey(raiz, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe") as chave:
                    candidatos.append(winreg.QueryValue(chave, None))
            except OSError:
                pass
    for caminho in candidatos:
        if caminho and os.path.isfile(caminho):
            return caminho
    for nome in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"):
        achado = shutil.which(nome)
        if achado:
            return achado
    raise Erro("chrome.exe nao encontrado. Defina o caminho em _detectar_chrome_exe.")


def garantir_chrome():
    if _chrome_ativo():
        log("Chrome WCL ja aberto na porta de debug. Reaproveitando.")
        return
    log("Abrindo o Chrome dedicado do WCL...")
    os.makedirs(CHROME_PROFILE_PATH, exist_ok=True)
    cmd = [
        _detectar_chrome_exe(),
        f"--remote-debugging-port={CHROME_DEBUG_PORT}",
        f"--user-data-dir={CHROME_PROFILE_PATH}",
        "--no-first-run",
        "--no-default-browser-check",
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--window-size=1366,900",
        "--lang=en-US",
        "--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    ]
    nulo = {"stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "close_fds": True}
    try:
        if os.name == "nt":
            subprocess.Popen(cmd, creationflags=0x00000008 | 0x00000200, **nulo)
        else:
            subprocess.Popen(cmd, start_new_session=True, **nulo)
    except OSError as exc:
        raise Erro(f"Nao consegui iniciar o Chrome: {exc}") from exc
    prazo = time.monotonic() + ESPERA_CHROME_SEG
    while time.monotonic() < prazo:
        if _chrome_ativo():
            return
        time.sleep(POLL_SEG)
    raise Erro(f"Chrome nao respondeu na porta {CHROME_DEBUG_PORT} (perfil {CHROME_PROFILE_PATH}).")


HEADERS_SCAN_QUERY = {   # reserva: finge vir da tela Scan Query (Pickup)
    "resource-code": "ScanQuery",
    "path": "/DSOperation/ScanManagement/ScanQuery?listType=Pickup",
    "X-Page-Path": "https://ds.imile.com/#/DSOperation/ScanManagement/ScanQuery?listType=Pickup",
    "sys-name": "DS", "sys-portal": "DS", "lang": "en_US", "timeZone": "-3",
}
REMOVER_RESERVA = {"priority", "accept-language", "user-agent"}


class CDP:
    def __init__(self, url_ws):
        self._url = url_ws
        self._ws = None
        self._id = 0
        self.rede = {}
        self.extras = {}
        self.setup = []
        self._replay = False
        self.contagem = {}
        self.urls_imile = []
        self.pendentes = set()
        self.atividade = time.monotonic()
        self.requisicoes = 0
        self._conectar()

    def _conectar(self):
        try:
            self._ws = websocket.create_connection(self._url, timeout=CDP_TIMEOUT_SEG, suppress_origin=True, skip_utf8_validation=True)
        except (websocket.WebSocketException, OSError) as exc:
            self._ws = None
            raise Erro(f"Nao consegui conectar na aba do Chrome ({self._url}): {exc}") from exc
        if self.setup and not self._replay:
            self._replay = True
            try:
                for metodo, parametros in self.setup:
                    self.comando(metodo, parametros)
            finally:
                self._replay = False
            log("AVISO: conexao com o Chrome refeita; Network.enable e patch reaplicados.")

    def fechar(self):
        if self._ws is not None:
            try:
                self._ws.close()
            except (websocket.WebSocketException, OSError):
                pass
            self._ws = None

    def reconectar(self):
        self.fechar()
        self._conectar()

    def comando(self, metodo, parametros=None, timeout=CDP_TIMEOUT_SEG):
        if self._ws is None:
            self._conectar()
        self._id += 1
        meu_id = self._id
        prazo = time.monotonic() + timeout
        try:
            self._ws.send(json.dumps({"id": meu_id, "method": metodo, "params": parametros or {}}))
            while True:
                restante = prazo - time.monotonic()
                if restante <= 0:
                    raise websocket.WebSocketTimeoutException("prazo esgotado")
                self._ws.settimeout(restante)
                msg = json.loads(self._ws.recv())
                if msg.get("id") == meu_id:
                    break
                self._evento(msg)
        except (websocket.WebSocketTimeoutException, TimeoutError) as exc:
            self.reconectar()
            raise CDPTimeout(f"Chrome nao respondeu a {metodo} em {timeout:.0f}s.") from exc
        except (websocket.WebSocketException, OSError) as exc:
            self.fechar()
            raise Erro(f"Conexao com o Chrome perdida durante {metodo}: {exc}") from exc
        except ValueError as exc:
            self.reconectar()
            raise Erro(f"Mensagem invalida do Chrome durante {metodo}: {exc}") from exc
        if msg.get("error"):
            raise CDPErro(f"{metodo}: {msg['error'].get('message', msg['error'])}")
        return msg.get("result") or {}

    def registrar(self, metodo, parametros=None):
        self.setup.append((metodo, parametros))
        self.comando(metodo, parametros)

    def _evento(self, msg):
        metodo = msg.get("method")
        if not metodo or not metodo.startswith("Network."):
            return
        self.contagem[metodo] = self.contagem.get(metodo, 0) + 1
        p = msg.get("params") or {}
        if metodo == "Network.requestWillBeSent":
            req = p.get("request") or {}
            url = (req.get("url") or "").split("?")[0]
            self.requisicoes += 1
            self.pendentes.add(p.get("requestId"))
            self.atividade = time.monotonic()
            if "imile" in url and url not in self.urls_imile and len(self.urls_imile) < 40:
                self.urls_imile.append(url)
            hs = req.get("headers") or {}
            if "imile.com" in url and req.get("method") != "OPTIONS" and any(_AUTH.search(k) for k in hs):
                self.api_geral = (p.get("requestId"), dict(hs), url)    # reserva: auth de qualquer chamada da API do iMile
            if "receive/query" in url and req.get("method") != "OPTIONS":
                info = self.rede.setdefault(p.get("requestId"), {"em": time.monotonic()})
                info["headers"] = dict(req.get("headers") or {})
                info["url"] = url
        elif metodo == "Network.requestWillBeSentExtraInfo":
            self.extras[p.get("requestId")] = dict(p.get("headers") or {})
            if len(self.extras) > 300:
                self.extras.pop(next(iter(self.extras)))
        elif metodo in ("Network.loadingFinished", "Network.loadingFailed"):
            self.pendentes.discard(p.get("requestId"))
            self.atividade = time.monotonic()

    def escutar(self, tempo):
        if self._ws is None:
            self._conectar()
        fim = time.monotonic() + tempo
        try:
            while True:
                restante = fim - time.monotonic()
                if restante <= 0:
                    return
                self._ws.settimeout(restante)
                self._evento(json.loads(self._ws.recv()))
        except (websocket.WebSocketTimeoutException, TimeoutError):
            return
        except (websocket.WebSocketException, OSError) as exc:
            self.fechar()
            raise Erro(f"Conexao com o Chrome perdida ao escutar eventos: {exc}") from exc
        except ValueError as exc:
            self.reconectar()
            raise Erro(f"Mensagem invalida do Chrome ao escutar eventos: {exc}") from exc

    def limpar_rede(self):
        self.rede.clear()
        self.extras.clear()
        self.contagem.clear()
        self.urls_imile.clear()
        self.pendentes.clear()
        self.requisicoes = 0
        self.atividade = time.monotonic()

    def ociosa(self, segundos):
        return not self.pendentes and time.monotonic() - self.atividade >= segundos

    def resumo_rede(self):
        eventos = ", ".join(f"{k.split('.')[1]}={v}" for k, v in sorted(self.contagem.items())) or "nenhum evento Network recebido"
        urls = "; ".join(self.urls_imile[-8:]) or "nenhuma"
        return f"{self.requisicoes} requisicoes de rede ({eventos}). URLs imile: {urls}"

    @staticmethod
    def _mesclar(extra, principal):
        """Um valor por nome (sem diferenciar maiuscula): fetch juntaria nomes repetidos com virgula e invalidaria o token."""
        saida = {}
        for k, v in list(extra.items()) + list(principal.items()):   # principal (requestWillBeSent) vence
            if k.startswith(":") or k.lower() in HEADERS_IGNORADOS:
                continue
            for antigo in [a for a in saida if a.lower() == k.lower()]:
                del saida[antigo]
            saida[k] = v
        return saida

    def cabecalhos_api(self):
        """Reserva quando a tela Scan Query nao monta: headers de autenticacao de qualquer chamada da API do iMile."""
        g = getattr(self, "api_geral", None)
        if not g:
            return None
        limpo = {k: v for k, v in self._mesclar(self.extras.get(g[0], {}), g[1]).items()
                 if not (k.lower().startswith(("sec-ch-ua", "sec-fetch-")) or k.lower() in REMOVER_RESERVA)}
        return self._mesclar(limpo, HEADERS_SCAN_QUERY), g[2]

    def cabecalhos_query(self):
        """None: a tela ainda nao chamou a API. (headers, url): primeira chamada (headers pode vir vazio se so ha cookies)."""
        for id_req, info in self.rede.items():
            if "headers" not in info:
                continue
            limpo = self._mesclar(self.extras.get(id_req, {}), info["headers"])
            if limpo or time.monotonic() - info["em"] >= ESPERA_EXTRA_SEG:
                return limpo, info.get("url", "")
        return None

    def avaliar(self, expressao, aguardar_promise=False, timeout=CDP_TIMEOUT_SEG):
        r = self.comando(
            "Runtime.evaluate",
            {"expression": expressao, "returnByValue": True, "awaitPromise": aguardar_promise, "userGesture": True},
            timeout,
        )
        exc = r.get("exceptionDetails")
        if exc:
            raise CDPErro((exc.get("exception") or {}).get("description") or exc.get("text") or "erro de JavaScript")
        return (r.get("result") or {}).get("value")


def conectar_aba():
    abas = [a for a in _devtools_json("/json/list") if isinstance(a, dict) and a.get("type") == "page"]
    marcadores = (SCAN_QUERY_MARCADOR, IMILE_HOST_MARCADOR, LOGIN_MARCADOR)
    aba = next((a for m in marcadores for a in abas if m in (a.get("url") or "")), None)
    if aba is None:
        aba = _devtools_json("/json/new?about:blank", metodo="PUT")
        log("Aba propria aberta para o iMile.")
    else:
        log("Aba do iMile ja aberta. Reaproveitando.")
    id_aba = aba.get("id")
    if not id_aba:
        raise Erro(f"Chrome devolveu uma aba sem identificador: {aba!r:.200}")
    _devtools(f"/json/activate/{id_aba}")
    return CDP(aba.get("webSocketDebuggerUrl") or f"ws://127.0.0.1:{CHROME_DEBUG_PORT}/devtools/page/{id_aba}")


def esperar(cdp, expressao, timeout):
    prazo = time.monotonic() + timeout
    while True:
        try:
            valor = cdp.avaliar(expressao, timeout=5)
        except CDPErro as exc:
            if "SyntaxError" in str(exc):
                raise
            valor = None
        except CDPTimeout:
            valor = None
        if valor:
            return valor
        if time.monotonic() >= prazo:
            return None
        time.sleep(POLL_SEG)


def url_atual(cdp):
    try:
        return cdp.avaliar("location.href", timeout=5) or ""
    except (CDPErro, CDPTimeout):
        return ""


# ---------------------------------------------------------------- JS
def js_xpath(xpath):
    return f"document.evaluate({json.dumps(xpath, ensure_ascii=False)}, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue"


def xpath_por_texto(textos, ci=False):
    if ci:
        cond = " or ".join(f'translate(normalize-space(text()),"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz")="{t.lower()}"' for t in textos)
        return f"//*[self::button or self::span or self::div or self::a][{cond}]"
    cond = " or ".join(f'normalize-space(text())="{t}"' for t in textos)
    return f"//*[self::button or self::span or self::div or self::a][{cond}]"


def js_focar(el):
    return "(() => { const e = " + el + "; if (!e) return false; e.focus(); if (e.select) e.select(); return document.activeElement === e; })()"


def js_valor(el):
    return "(() => { const e = " + el + "; return e ? e.value : null; })()"


def js_definir(el, valor):
    v = json.dumps(valor, ensure_ascii=False)
    return (
        "(() => { const e = " + el + "; if (!e) return false; "
        "Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, " + v + "); "
        "e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); "
        "return e.value === " + v + "; })()"
    )


def preencher_campo(cdp, el, valor, rotulo):
    if valor and cdp.avaliar(js_focar(el)):
        cdp.comando("Input.insertText", {"text": valor})
    if cdp.avaliar(js_valor(el)) == valor:
        return
    if not cdp.avaliar(js_definir(el, valor)):
        raise Erro(f"Nao consegui preencher o campo de {rotulo}.")


JS_ESTADO = """(() => {
    if (window.__coletaNav) return null;
    if (location.href.includes(%s)) {
        return %s ? 'login' : null;
    }
    for (const e of document.querySelectorAll(%s)) {
        if ((e.innerText || '').includes('|')) return 'logado';
    }
    return null;
})()""" % (json.dumps(LOGIN_MARCADOR), js_xpath(XPATH_USUARIO), json.dumps(SELETOR_REGIAO))

JS_REGIAO = """(() => {
    if (window.__coletaNav) return null;
    for (const e of document.querySelectorAll(%s)) {
        const t = (e.innerText || '').trim();
        if (t.includes('|')) return t;
    }
    return null;
})()""" % json.dumps(SELETOR_REGIAO)

LOGIN_FALHAS_PARA_BLOQUEAR = 3
LOGIN_PAUSA_SEG = 6 * 3600
GUARDA_LOGIN = Path(os.environ.get("WC_GUARDA_LOGIN") or (PASTA_SAIDA / "login-recusado.json"))
JS_OUVIR_LOGIN = """(() => {
    window.__resp = [];
    const anota = (url, status, corpo) => {
        if (!/ucenter|login|auth|token|captcha|verify/i.test(url)) return;
        let j = {}; try { j = JSON.parse(corpo) || {}; } catch (e) {}
        const o = j.resultObject;
        if (/imile.login/.test(url) && o && typeof o === 'object') window.__campos = Object.entries(o).map(([k, v]) => typeof v === 'boolean' ? k + ':' + v : k).join(',') + ' mfa=' + Object.entries((o.user_info || {}).userMfaInfoDTO || {}).map(([k, v]) => typeof v === 'boolean' ? k + ':' + v : k).join(',');
        window.__resp.push([new URL(url, location.href).pathname, status, j.resultCode || j.code || '', j.message || j.msg || ''].join(' '));
    };
    const abre = XMLHttpRequest.prototype.open, envia = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) { this.__u = String(u); return abre.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function () { this.addEventListener('loadend', () => { let c = ''; try { c = this.responseText; } catch (e) {} anota(this.__u, this.status, c); }); return envia.apply(this, arguments); };
    const busca = window.fetch;
    window.fetch = async function (u) { const r = await busca.apply(this, arguments); r.clone().text().then(c => anota(String(u.url || u), r.status, c)); return r; };
    return true;
})()"""
JS_MSG_LOGIN = """(() => {
    const t = [...(window.__resp || [])];
    for (const e of document.querySelectorAll('.el-message, .el-message-box__message, .el-form-item__error, .el-notification__content, .ant-message-notice, .ant-form-item-explain-error, [role=alert], .MuiAlert-message, .MuiSnackbarContent-message, .MuiFormHelperText-root.Mui-error, .MuiDialogContent-root')) {
        const x = (e.innerText || '').trim();
        if (x && e.offsetParent !== null && !t.includes(x)) t.push(x);
    }
    return t.join(' | ');
})()"""


JS_DIAG_LOGIN = """(() => 'campos=' + (window.__campos || '-') + ' | storage=' + Object.keys(localStorage).join(',') + ' | cookies=' + document.cookie.split(';').map(c => c.split('=')[0].trim()).join(',') + ' | tela=' + [...document.querySelectorAll('[role=dialog], form, .MuiDialog-root, .ant-modal')].map(e => e.innerText).join(' / ').slice(0, 350))()"""


def id_credencial():
    return hashlib.sha256(f"{IMILE_LOGIN}\0{IMILE_SENHA}".encode()).hexdigest()[:4]


def guarda_login_ler():
    try:
        return json.loads(GUARDA_LOGIN.read_text())
    except (OSError, ValueError):
        return None


def guarda_login_gravar(d):
    try:
        GUARDA_LOGIN.parent.mkdir(parents=True, exist_ok=True)
        GUARDA_LOGIN.write_text(json.dumps(d, ensure_ascii=False))
    except OSError:
        pass


def guarda_login_apagar():
    try:
        GUARDA_LOGIN.unlink()
    except OSError:
        pass


JS_FORA_DO_LOGIN = "!location.href.includes(%s)" % json.dumps(LOGIN_MARCADOR)
JS_EXISTE_USUARIO = "!!" + js_xpath(XPATH_USUARIO)


MENU_CSS = ".ant-menu, aside, nav, header, [class*='sider' i], .ImileSMN-Menu3-root"


def js_clicar(xpath, fora_do_menu=False):
    return """(() => {
    const r = document.evaluate(__XPATH__, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    for (let i = 0; i < r.snapshotLength; i++) {
        const e = r.snapshotItem(i);
        if (!e.getClientRects().length) continue;
        if (__FORA__ && e.closest(__MENU__)) continue;
        const s = getComputedStyle(e);
        if (s.visibility === 'hidden' || s.pointerEvents === 'none') continue;
        const b = e.closest('button');
        if (e.disabled || (b && b.disabled)) continue;
        e.click();
        return true;
    }
    if (__FORA__) {
        const n = document.querySelector('.scene-filter-query.ImileActionButton-root, .scene-filter-query');
        if (n && n.getClientRects().length && !n.disabled && !n.classList.contains('disabled')) { n.click(); return true; }
    }
    return false;
})()""".replace("__XPATH__", json.dumps(xpath, ensure_ascii=False)).replace("__FORA__", json.dumps(fora_do_menu)).replace("__MENU__", json.dumps(MENU_CSS))


JS_CLICAR_LOGIN = js_clicar(xpath_por_texto(TEXTOS_BOTAO_LOGIN))
JS_CLICAR_QUERY = js_clicar(xpath_por_texto(TEXTOS_BOTAO_QUERY, True), True)

JS_PATCH_CAPTURA = """(() => {
    window.__hdrMap = window.__hdrMap || {};
    if (!window.__patchedQueryCapture) {
        window.__patchedQueryCapture = true;
        const origOpen = XMLHttpRequest.prototype.open;
        const origSetHdr = XMLHttpRequest.prototype.setRequestHeader;
        const origSend = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function(method, url) {
            this.__url = url;
            if (url && String(url).indexOf('receive/query') !== -1) { this.__capture = {}; }
            return origOpen.apply(this, arguments);
        };
        XMLHttpRequest.prototype.setRequestHeader = function(name, value) {
            if (this.__capture) { this.__capture[name] = value; }
            return origSetHdr.apply(this, arguments);
        };
        XMLHttpRequest.prototype.send = function(body) {
            if (this.__capture) { window.__hdrMap = this.__capture; window.__hdrUrl = String(this.__url).split('?')[0]; }
            return origSend.apply(this, arguments);
        };
        const origFetch = window.fetch;
        window.fetch = function(input, init) {
            try {
                const url = typeof input === 'string' ? input : ((input && input.url) || '');
                if (url.indexOf('receive/query') !== -1 && !window.__coletaPropria) {
                    const h = {};
                    const src = (init && init.headers) || (input && input.headers);
                    if (src) {
                        if (typeof src.forEach === 'function' && !Array.isArray(src)) { src.forEach((v, k) => { h[k] = v; }); }
                        else if (Array.isArray(src)) { src.forEach(par => { h[par[0]] = par[1]; }); }
                        else { Object.keys(src).forEach(k => { h[k] = src[k]; }); }
                    }
                    window.__hdrMap = h;
                    window.__hdrUrl = String(url).split('?')[0];
                }
            } catch (e) {}
            return origFetch.apply(this, arguments);
        };
    }
    return true;
})()"""

JS_CAPTURA_HEADERS = JS_PATCH_CAPTURA + "; window.__hdrMap = {}; window.__hdrUrl = ''; true"
JS_PRONTO = "document.readyState === 'complete'"
JS_MENSAGEM_TELA = "(() => { const e = document.querySelector('.ant-message-notice-content, .ant-form-item-explain-error, .ant-notification-notice-message, .el-message'); return e ? (e.innerText || '').trim().slice(0, 160) : ''; })()"


def js_estado(xpath, fora_do_menu=False):
    return """(() => {
    const r = document.evaluate(__XPATH__, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    let achou = false;
    for (let i = 0; i < r.snapshotLength; i++) {
        const e = r.snapshotItem(i);
        if (!e.getClientRects().length) continue;
        if (__FORA__ && e.closest(__MENU__)) continue;
        achou = true;
        const b = e.closest('button');
        if (!(e.disabled || (b && b.disabled))) return 'habilitado';
    }
    if (__FORA__) {
        const n = document.querySelector('.scene-filter-query');
        if (n && n.getClientRects().length) return (n.disabled || n.classList.contains('disabled')) ? 'desabilitado' : 'habilitado';
    }
    return achou ? 'desabilitado' : 'ausente';
})()""".replace("__XPATH__", json.dumps(xpath, ensure_ascii=False)).replace("__FORA__", json.dumps(fora_do_menu)).replace("__MENU__", json.dumps(MENU_CSS))


JS_ESTADO_QUERY = js_estado(xpath_por_texto(TEXTOS_BOTAO_QUERY, True), True)

JS_TELA_SCAN = """(() => {
    const nova = document.querySelector('.scene-filter-query');   // tela Imile* (04/12/2026)
    if (document.title === 'DS - Scan query' && nova && nova.getClientRects().length) return true;
    const r = document.evaluate(%s, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    let botao = null;
    for (let i = 0; i < r.snapshotLength; i++) {
        const e = r.snapshotItem(i);
        if (e.getClientRects().length && !e.closest(%s)) { botao = e; break; }
    }
    if (!botao) return false;
    const area = botao.parentElement.closest('form, .ant-form, [class*="search" i], [class*="filter" i], .ant-card, .ant-pro-card') || botao.parentElement;
    const base = (area && area.parentElement) || area || document;
    return [...base.querySelectorAll('input:not([type=hidden]), .ant-select, .ant-picker')].some(x => x.getClientRects().length > 0);
})()""" % (json.dumps(xpath_por_texto(TEXTOS_BOTAO_QUERY, True), ensure_ascii=False), json.dumps(MENU_CSS))

JS_ROTEAR_HASH = """(() => {
    window.__coletaNav = false;
    const alvo = %s;
    if (location.hash !== alvo) { history.pushState(null, '', location.pathname + location.search + alvo); }
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return location.href.split('?')[0];
})()""" % json.dumps(SCAN_QUERY_URL[SCAN_QUERY_URL.index("#"):])

JS_ITENS_MENU = """(() => {
    const itens = [...document.querySelectorAll('.ant-menu-item, .ant-menu-submenu-title, [role="menuitem"], aside a, nav a, .ImileSMN-Menu3-root')]
        .filter(e => e.getClientRects().length).map(e => (e.innerText || '').trim().replace(/\\s+/g, ' ')).filter(Boolean);
    return JSON.stringify([...new Set(itens)].slice(0, 25));
})()"""


def js_clicar_menu(padrao):
    return """(() => {
    const re = new RegExp(%s, 'i');
    for (const e of document.querySelectorAll('.ant-menu-item, .ant-menu-submenu-title, [role="menuitem"], aside a, nav a, .ImileSMN-Menu3-root')) {
        const t = (e.innerText || '').trim().replace(/\\s+/g, ' ');
        if (e.getClientRects().length && t && re.test(t)) { e.click(); return t; }
    }
    return '';
})()""" % json.dumps(padrao)

JS_TEM_HEADERS = "Object.keys(window.__hdrMap || {}).length > 0"

JS_FETCH = """(async () => {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), %(TIMEOUT)d);
    window.__coletaPropria = true;
    try {
        const r = await fetch(%(URL)s, {
            method: 'POST',
            headers: Object.assign({}, window.__hdrMap || {}, {'Content-Type': 'application/json'}),
            body: %(CORPO)s,
            signal: controle.signal
        });
        if (typeof CompressionStream === 'undefined' || !r.body) {
            return {http: r.status, gz: false, dados: await r.text()};
        }
        const blob = await new Response(r.body.pipeThrough(new CompressionStream('gzip'))).blob();
        const dataUrl = await new Promise((ok, falha) => {
            const leitor = new FileReader();
            leitor.onload = () => ok(leitor.result);
            leitor.onerror = () => falha(leitor.error);
            leitor.readAsDataURL(blob);
        });
        return {http: r.status, gz: true, dados: dataUrl.slice(dataUrl.indexOf(',') + 1)};
    } catch (e) {
        return {erro: (e && e.name === 'AbortError') ? 'sem resposta em ' + (%(TIMEOUT)d / 1000) + 's' : String((e && e.message) || e)};
    } finally {
        window.__coletaPropria = false;
        clearTimeout(relogio);
    }
})()"""


# ---------------------------------------------------------------- sessao iMile
def verificar_regiao(texto):
    if texto is None:
        raise Erro("Indicador de regiao nao encontrado na tela; nao da para confirmar que e DS FM WCL.")
    if REGIAO_ESPERADA not in texto:
        raise Erro(f"Regiao atual '{texto}' diferente da esperada '{REGIAO_ESPERADA}'. Troque a regiao no iMile e rode de novo.")
    log(f"Regiao confirmada: {texto}")


class Sessao:
    def __init__(self, cdp):
        self.cdp = cdp

    def navegar(self, url):
        try:
            self.cdp.avaliar("window.__coletaNav = true", timeout=5)
        except (CDPErro, CDPTimeout):
            pass
        try:
            r = self.cdp.comando("Page.navigate", {"url": url}, timeout=PAGE_LOAD_TIMEOUT_SEG)
            if r.get("errorText"):
                log(f"AVISO: navegacao para {url} retornou {r['errorText']}; seguindo.")
            if not r.get("loaderId"):
                self.cdp.comando("Page.reload", {}, timeout=PAGE_LOAD_TIMEOUT_SEG)
        except CDPTimeout:
            log(f"AVISO: tempo esgotado carregando {url}; interrompendo o carregamento e seguindo.")
            try:
                self.cdp.comando("Page.stopLoading", timeout=5)
            except (CDPErro, CDPTimeout):
                pass

    def _login(self):
        log("Efetuando login...")
        guarda = guarda_login_ler()
        if guarda and guarda.get("id") == id_credencial() and guarda.get("seguidas", 0) >= LOGIN_FALHAS_PARA_BLOQUEAR and time.time() - guarda.get("ts", 0) < LOGIN_PAUSA_SEG:
            raise Erro(f"Login nao tentado: esta senha ja foi recusada pelo iMile em {guarda.get('quando')} ({guarda.get('msg') or 'sem mensagem'}). Atualize o segredo IMILE_SENHA; o robo volta sozinho na execucao seguinte (ou tenta de novo em ate 6h).")
        if not esperar(self.cdp, JS_EXISTE_USUARIO, ESPERA_ELEMENTO_SEG):
            raise Erro("Campo de usuario nao apareceu na tela de login.")
        preencher_campo(self.cdp, js_xpath(XPATH_USUARIO), IMILE_LOGIN, "usuario")
        preencher_campo(self.cdp, js_xpath(XPATH_SENHA), IMILE_SENHA, "senha")
        self.cdp.avaliar(JS_OUVIR_LOGIN)
        if not esperar(self.cdp, JS_CLICAR_LOGIN, ESPERA_ELEMENTO_SEG):
            raise Erro("Botao Login nao encontrado/clicavel.")
        if esperar(self.cdp, JS_FORA_DO_LOGIN, ESPERA_LOGIN_SEG) is None:
            try:
                msg = (self.cdp.avaliar(JS_MSG_LOGIN, timeout=5) or "").strip().replace(IMILE_LOGIN, "***")[:300]
            except (CDPErro, CDPTimeout):
                msg = ""
            if "/imile/login 200 success" in msg:
                log("Login aceito pelo iMile, mas a tela nao mudou; abrindo o sistema direto.")
                log("Diagnostico antes: " + str(self.cdp.avaliar(JS_DIAG_LOGIN, timeout=5)).replace(IMILE_LOGIN, "***")[:600])
                self.navegar(SCAN_QUERY_URL)
                if esperar(self.cdp, JS_ESTADO, ESPERA_ESTADO_SEG) == "logado":
                    guarda_login_apagar()
                    log("Login efetuado.")
                    return
                guarda_login_apagar()
                log(f"Diagnostico: chamadas [{msg}]")
                log("Diagnostico: " + str(self.cdp.avaliar(JS_DIAG_LOGIN, timeout=5)).replace(IMILE_LOGIN, "***")[:600])
                raise Erro(f"O iMile aceitou a senha, mas o sistema nao abriu (pagina: {url_atual(self.cdp).split('?')[0]}).")
            seguidas =(guarda.get("seguidas", 0) if guarda and guarda.get("id") == id_credencial() else 0) + 1
            bloqueado = seguidas >= LOGIN_FALHAS_PARA_BLOQUEAR
            guarda_login_gravar({"id": id_credencial(), "quando": datetime.now().strftime("%d/%m/%Y %H:%M"), "ts": time.time(), "msg": msg, "seguidas": seguidas})
            raise Erro(f"Login recusado pelo iMile. Mensagem da tela: {msg or 'nenhuma'}. Tentativa {seguidas} com esta senha" + ("; novas tentativas suspensas por 6h ou ate o segredo IMILE_SENHA mudar." if bloqueado else "."))
        guarda_login_apagar()
        log("Login efetuado.")

    def abrir_tela(self):
        self.navegar(SCAN_QUERY_URL)
        estado = esperar(self.cdp, JS_ESTADO, ESPERA_ESTADO_SEG)
        if estado is None:
            log("Tela nao carregou nem redirecionou ao login; tentando pela pagina de login...")
            self.navegar(IMILE_LOGIN_URL)
            estado = esperar(self.cdp, JS_ESTADO, ESPERA_ESTADO_SEG)
        if estado == "login" or (estado is None and LOGIN_MARCADOR in url_atual(self.cdp)):
            self._login()
        elif estado == "logado":
            log("Sessao ja logada.")
        else:
            log("AVISO: nao consegui identificar se a sessao esta logada; prosseguindo mesmo assim.")
        if SCAN_QUERY_MARCADOR not in url_atual(self.cdp):
            self.navegar(SCAN_QUERY_URL)
        return esperar(self.cdp, JS_REGIAO, ESPERA_REGIAO_SEG)

    def _tela_montada(self, via, timeout):
        if esperar(self.cdp, JS_TELA_SCAN, timeout):
            log(f"Tela Scan Query montada via {via}.")
            return True
        return False

    def _garantir_tela(self):
        cdp = self.cdp
        cdp.avaliar("window.__coletaNav = false")
        if self._tela_montada("navegacao", ESPERA_TELA_SEG):
            return True
        cdp.avaliar(JS_ROTEAR_HASH)
        if self._tela_montada("hash", ESPERA_TELA_ROTA_SEG):
            return True
        itens = cdp.avaliar(JS_ITENS_MENU) or "[]"
        log(f"Itens de menu encontrados: {itens}")
        for padrao in MENU_SCAN:
            clicado = cdp.avaliar(js_clicar_menu(padrao))
            if clicado:
                log(f"Menu clicado: {clicado}")
            if clicado and self._tela_montada("menu", ESPERA_TELA_MENU_SEG):
                return True
        try:
            cdp.comando("Page.reload", {}, timeout=PAGE_LOAD_TIMEOUT_SEG)
        except CDPTimeout:
            log("AVISO: tempo esgotado recarregando a tela; seguindo.")
        if self._tela_montada("reload", ESPERA_TELA_RELOAD_SEG):
            return True
        log(f"Tela Scan Query ausente; URL atual: {url_atual(cdp).split('?')[0]}; titulo: {cdp.avaliar('document.title')}; itens de menu: {cdp.avaliar(JS_ITENS_MENU) or '[]'}")
        return False

    def _instalar(self):
        self.cdp.registrar("Network.enable")
        self.cdp.registrar("Page.addScriptToEvaluateOnNewDocument", {"source": JS_PATCH_CAPTURA})

    def _capturar(self):
        cdp = self.cdp
        cdp.comando("Network.enable")
        cdp.limpar_rede()
        cdp.avaliar(JS_CAPTURA_HEADERS)
        cliques, clique_em, ultimo_estado = 0, None, ""
        inicio = time.monotonic()
        prazo = inicio + ESPERA_CAPTURA_SEG
        while time.monotonic() < prazo:
            agora = time.monotonic()
            livre = cdp.ociosa(OCIOSA_SEG) or agora - inicio >= ESPERA_OCIOSA_MAX_SEG
            if cliques < MAX_CLIQUES_QUERY and (clique_em is None or agora - clique_em >= REINTENTO_CLIQUE_SEG) and livre and cdp.avaliar(JS_PRONTO):
                estado = cdp.avaliar(JS_ESTADO_QUERY)
                if estado != ultimo_estado:
                    log(f"Botao Query: {'encontrado' if estado == 'habilitado' else estado}.")
                ultimo_estado = estado
                if estado == "habilitado" and cdp.avaliar(JS_CLICAR_QUERY):
                    cliques += 1
                    clique_em = time.monotonic()
                    log(f"Botao Query: clicado ({cliques}/{MAX_CLIQUES_QUERY}).")
            cdp.escutar(POLL_SEG)
            achado = cdp.cabecalhos_query()
            if achado is not None:
                headers, url = achado
                cdp.avaliar("window.__hdrMap = " + json.dumps(headers))
                log(f"Consulta disparada: {url}")
                log("Headers capturados via CDP.")
                return True
            if cdp.avaliar(JS_TEM_HEADERS):
                log(f"Consulta disparada: {cdp.avaliar('window.__hdrUrl') or '(url nao registrada)'}")
                log("Headers capturados via patch da pagina.")
                return True
        log(f"Diagnostico: {cdp.resumo_rede()}. Cliques: {cliques}. Botao Query: {ultimo_estado or 'nao verificado'}. Mensagem na tela: {cdp.avaliar(JS_MENSAGEM_TELA) or 'nenhuma'}. URL atual: {url_atual(cdp).split('?')[0]}; titulo: {cdp.avaliar('document.title')}.")
        return False

    def _usar_reserva(self):
        """A tela Scan Query nao montou (iMile mudou a tela em 02/12/2026): usa a autenticacao de outra chamada da API, ja logada."""
        self.cdp.escutar(2)
        achado = self.cdp.cabecalhos_api()
        if not achado:
            log("Reserva: nenhuma chamada autenticada da API do iMile observada.")
            return False
        headers, url = achado
        self.cdp.avaliar("window.__hdrMap = " + json.dumps(headers))
        log(f"Reserva: headers de autenticacao capturados de {url} ({', '.join(sorted(headers))}).")
        return True

    def preparar(self):
        for tentativa in range(1, MAX_TENTATIVAS_CAPTURA + 1):
            self._instalar()
            verificar_regiao(self.abrir_tela())
            self.cdp.escutar(1)
            if self._garantir_tela():
                log("Capturando headers da consulta da tela...")
                if self._capturar():
                    return
            elif self._usar_reserva():
                return
            log(f"AVISO: headers nao capturados. Tentativa {tentativa}/{MAX_TENTATIVAS_CAPTURA}; recarregando a tela...")
        raise Erro("Nao consegui capturar os headers de autenticacao (a consulta da tela nao chamou a API).")


# ---------------------------------------------------------------- API
def _texto(v):
    if v is None:
        return ""
    if isinstance(v, str):
        return v
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, Decimal):
        return format(v, "f")
    return json.dumps(v, ensure_ascii=False, default=str)


def _projetar_registro(obj):
    # object_hook: todo dict com waybillNo vira tupla na ordem das colunas
    if CHAVES[0] in obj:
        return tuple(_texto(obj.get(c)) for c in CHAVES)
    return obj


def _inteiro(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v
    if isinstance(v, Decimal) and v == v.to_integral_value():
        return int(v)
    if isinstance(v, str) and v.strip().isdigit():
        return int(v.strip())
    return None


def _resultado(resposta, projetar):
    if not isinstance(resposta, dict):
        raise ApiTransitoria(f"retorno inesperado do navegador: {resposta!r:.200}")
    if resposta.get("erro"):
        raise ApiTransitoria(f"falha de rede: {resposta['erro']}")
    bruto = resposta.get("dados")
    if not isinstance(bruto, str):
        raise ApiTransitoria("resposta sem corpo")
    try:
        corpo = gzip.decompress(base64.b64decode(bruto, validate=True)) if resposta.get("gz") else bruto.encode("utf-8")
    except (ValueError, OSError, EOFError, zlib.error) as exc:
        raise ApiTransitoria(f"resposta comprimida corrompida ({exc})") from exc
    status = resposta.get("http")
    if status in HTTP_AUTENTICACAO:
        raise ApiAutenticacao(f"HTTP {status}")
    if status in HTTP_TRANSITORIOS:
        raise ApiTransitoria(f"HTTP {status}")
    if status != 200:
        raise Erro(f"API respondeu HTTP {status}: {corpo[:200]!r}")
    try:
        dados = json.loads(corpo, object_hook=projetar, parse_float=Decimal)
    except ValueError as exc:
        raise ApiTransitoria(f"resposta da API nao e JSON valido ({exc})") from exc
    if not isinstance(dados, dict):
        raise ApiTransitoria(f"resposta da API inesperada: {corpo[:200]!r}")
    if dados.get("status") != "success":
        codigo = str(dados.get("resultCode", ""))
        if codigo in ("00002", "00018"):  # token expirado/invalido -> renovar sessao
            raise ApiAutenticacao(f"token expirado (resultCode {codigo})")
        if codigo == RESULT_CODE_SISTEMA_OCUPADO:
            raise ApiTransitoria(f"sistema ocupado (resultCode {codigo})")
        if codigo == RESULT_CODE_LOTE_GRANDE:
            raise ApiLoteGrande(f"lote grande demais (resultCode {codigo})")
        raise Erro(f"API retornou erro: {dados.get('message')} (resultCode={codigo})")
    resultado = dados.get("resultObject") or {}
    if not isinstance(resultado, dict):
        raise Erro(f"Estrutura inesperada em resultObject: {resultado!r:.200}")
    return resultado


def _interpretar(resposta):
    resultado = _resultado(resposta, _projetar_registro)
    registros = resultado.get("results") or []
    if not isinstance(registros, list) or any(not isinstance(r, tuple) for r in registros):
        raise Erro(f"Estrutura inesperada em results: {registros!r:.200}")
    paginacao = resultado.get("pagination")
    total = _inteiro(paginacao.get("totalResult")) if isinstance(paginacao, dict) else None
    return registros, total


def consultar_pagina(sessao, pagina, tamanho, inicio, fim, exigir_registros=False):
    corpo = json.dumps({
        "currentPage": pagina, "showCount": tamanho, "startTime": inicio, "endTime": fim,
        "filterSystem": False, "searchNoList": [], "sellerIds": [],
    })
    expressao = JS_FETCH % {"TIMEOUT": FETCH_TIMEOUT_SEG * 1000, "URL": json.dumps(SCAN_QUERY_API), "CORPO": json.dumps(corpo)}
    ultimo_erro = ""
    for tentativa in range(1, MAX_TENTATIVAS_API + 1):
        try:
            resposta = sessao.cdp.avaliar(expressao, aguardar_promise=True, timeout=FETCH_TIMEOUT_SEG + CDP_MARGEM_FETCH_SEG)
            registros, total = _interpretar(resposta)
            if exigir_registros and total and not registros:
                raise ApiTransitoria(f"API informou total {total} mas devolveu 0 registros")
            return registros, total
        except (ApiTransitoria, CDPTimeout, CDPErro) as exc:
            ultimo_erro = str(exc)
        if tentativa < MAX_TENTATIVAS_API:
            espera = min(ESPERA_BASE_RETENTATIVA_SEG * 2 ** (tentativa - 1), ESPERA_MAX_RETENTATIVA_SEG)
            log(f"Consulta da pagina {pagina} falhou: {ultimo_erro}. Tentativa {tentativa}/{MAX_TENTATIVAS_API}. Nova em {espera}s...")
            time.sleep(espera)
    raise Erro(f"Consulta da pagina {pagina} falhou apos {MAX_TENTATIVAS_API} tentativas: {ultimo_erro}")


def consultar_central(sessao, lote, renovar=True, confirmar=True):
    hoje = date.today().isoformat()
    corpo = json.dumps({
        "currentPage": 1, "showCount": len(lote), "waybillNos": lote, "referenceNos": [], "labelOrderCodes": [],
        "mainWaybillNos": [], "platformNos": [], "dateSearchType": "waybill",
        "startTime": f"{hoje} 00:00:00", "endTime": f"{hoje} 23:59:59", "actualReceiveStation": "",
    })
    expressao = JS_FETCH % {"TIMEOUT": CENTRAL_TIMEOUT_SEG * 1000, "URL": json.dumps(CENTRAL_QUERY_API), "CORPO": json.dumps(corpo)}
    meio = len(lote) // 2
    ultimo_erro, registros = "", None
    for tentativa in range(1, MAX_TENTATIVAS_API + 1):
        try:
            resposta = sessao.cdp.avaliar(expressao, aguardar_promise=True, timeout=CENTRAL_TIMEOUT_SEG + CDP_MARGEM_FETCH_SEG)
            registros = _resultado(resposta, None).get("results") or []
            if not registros and confirmar and len(lote) > CENTRAL_LOTE_VAZIO_SUSPEITO:
                registros = None
                raise ApiTransitoria("Central Waybill devolveu lote vazio")
            break
        except ApiAutenticacao:
            if not renovar:
                raise
            sessao.preparar()
            return consultar_central(sessao, lote, False, confirmar)
        except (ApiTransitoria, CDPTimeout, CDPErro) as exc:
            ultimo_erro = str(exc)
        except Erro as exc:
            if meio and (isinstance(exc, ApiLoteGrande) or "HTTP 524" in str(exc)):
                return {**consultar_central(sessao, lote[:meio], renovar, confirmar), **consultar_central(sessao, lote[meio:], renovar, confirmar)}
            raise
        if tentativa < MAX_TENTATIVAS_API:
            time.sleep(min(ESPERA_BASE_RETENTATIVA_SEG * 2 ** (tentativa - 1), ESPERA_MAX_RETENTATIVA_SEG))
    if registros is None:
        raise Erro(f"Central Waybill falhou apos {MAX_TENTATIVAS_API} tentativas: {ultimo_erro}")
    if registros and not getattr(consultar_central, "campos_vistos", False):
        consultar_central.campos_vistos = True
        log(f"Central Waybill: campos da resposta: {', '.join(sorted(registros[0]))}")
    achados = {str(r.get("waybillNo")): ["" if r.get(c) is None else str(r.get(c)) for c in CAMPOS_CENTRAL] for r in registros}
    faltam = [w for w in lote if w not in achados]
    if faltam and len(faltam) < len(lote):
        achados.update(consultar_central(sessao, faltam, renovar, False))
    return achados


def atualizar_performance(raw, sessao, exportados=()):
    try:
        performance.atualizar(raw, PASTA_SAIDA, sessao and (lambda lote: consultar_central(sessao, lote)), log, exportados)
    except Exception as exc:
        log(f"ERRO Performance: {exc}")
        performance.marcar(PASTA_SAIDA, date.today().isoformat(), "central", True)


def paginar(sessao, primeira, total, inicio, fim):
    tamanho = len(primeira)
    melhor = primeira
    log(f"AVISO: a API cortou a resposta ({tamanho} de {total}). Paginando de {tamanho} em {tamanho}...")
    for rodada in range(1, MAX_RODADAS_PAGINACAO + 1):
        if rodada > 1:
            primeira, total = consultar_pagina(sessao, 1, tamanho, inicio, fim, exigir_registros=True)
            if total is None or not primeira:
                raise Erro("A API deixou de informar o total ou devolveu a pagina 1 vazia durante a paginacao.")
        registros = list(primeira)
        paginas = -(-total // tamanho)
        estavel = True
        for pagina in range(2, paginas + 1):
            lote, total_pagina = consultar_pagina(sessao, pagina, tamanho, inicio, fim)
            if total_pagina != total:
                log(f"AVISO: o total mudou durante a paginacao ({total} -> {total_pagina}).")
                estavel = False
                break
            if not lote:
                log(f"AVISO: a pagina {pagina} veio vazia antes de completar o total.")
                break
            if lote == primeira[:len(lote)]:
                raise Erro("A API ignora a paginacao (devolveu a pagina 1 de novo).")
            registros.extend(lote)
        if estavel and len(registros) == total:
            return registros
        if len(registros) > len(melhor):
            melhor = registros
        log(f"AVISO: rodada {rodada}/{MAX_RODADAS_PAGINACAO} inconsistente ({len(registros)} de {total}). Refazendo...")
    raise Erro(f"Nao consegui obter todos os registros ({len(melhor)} de {total}). Arquivo NAO gerado para nao gravar dados incompletos.")


def buscar(sessao, inicio, fim):
    fmt = "%Y-%m-%d %H:%M:%S"
    try:
        registros, total = consultar_pagina(sessao, 1, SHOW_COUNT, inicio, fim, exigir_registros=True)
    except Erro as exc:
        # HTTP 524: a iMile corta a resposta que passa de ~15 s -> divide o periodo ao meio
        ini, fi = datetime.strptime(inicio, fmt), datetime.strptime(fim, fmt)
        if "HTTP 524" not in str(exc) or (fi - ini).total_seconds() < 120:
            raise
        meio = (ini + (fi - ini) // 2).replace(microsecond=0)
        log(f"Janela {inicio} -> {fim}: {exc}. Dividindo em {meio:%H:%M:%S}...")
        return buscar(sessao, inicio, meio.strftime(fmt)) + buscar(sessao, (meio + timedelta(seconds=1)).strftime(fmt), fim)
    if total is None:
        log("AVISO: a API nao informou o total; nao da para confirmar que todos os registros vieram.")
        return registros
    if len(registros) >= total:
        if len(registros) > total:
            log(f"AVISO: a API devolveu mais registros ({len(registros)}) do que o total informado ({total}).")
        return registros
    ini, fi = datetime.strptime(inicio, fmt), datetime.strptime(fim, fmt)
    if (fi - ini).total_seconds() < 2:
        return paginar(sessao, registros, total, inicio, fim)
    meio = (ini + (fi - ini) // 2).replace(microsecond=0)
    log(f"Janela {inicio} -> {fim} passou do limite ({len(registros)} de {total}). Dividindo em {meio:%H:%M:%S}...")
    return buscar(sessao, inicio, meio.strftime(fmt)) + buscar(sessao, (meio + timedelta(seconds=1)).strftime(fmt), fim)


def buscar_dia(sessao, dia):
    texto = dia.isoformat()
    inicio, fim = f"{texto} 00:00:00", f"{texto} 23:59:59"
    if dia == date.today():
        fim = datetime.now().strftime("%Y-%m-%d %H:%M:%S")  # congela o fim para o total nao crescer durante a paginacao
    try:
        return buscar(sessao, inicio, fim)
    except ApiAutenticacao as exc:
        log(f"AVISO: a API recusou a autenticacao ({exc}); renovando a sessao e os headers...")
    sessao.preparar()
    try:
        return buscar(sessao, inicio, fim)
    except ApiAutenticacao as exc:
        raise Erro(f"A API recusou a autenticacao mesmo apos renovar a sessao ({exc}).") from exc


# ---------------------------------------------------------------- validacao + saida
def validar(registros):
    """Loga e devolve (distintos, sem_waybill, fora_da_estacao)."""
    if len(registros) > MAX_LINHAS_XLSX:
        raise Erro(f"{len(registros)} registros excedem o limite de linhas do Excel ({MAX_LINHAS_XLSX}).")
    sem_waybill = sum(1 for r in registros if not r[0])
    distintos = len({r[0] for r in registros if r[0]})
    fora = [r[IDX_STATION] for r in registros if REGIAO_ESPERADA not in r[IDX_STATION]]
    log(f"Validacao: {len(registros)} registros, {distintos} waybills distintos, {sem_waybill} sem waybill, "
        f"{len(fora)} com Scan Station diferente de '{REGIAO_ESPERADA}'.")
    if not registros:
        log("AVISO: 0 registros devolvidos pela API (domingo/feriado sem coleta, ou falha). Sera reconferido na proxima execucao.")
    if fora:
        contagem = {}
        for s in fora:
            contagem[s or "(vazio)"] = contagem.get(s or "(vazio)", 0) + 1
        log(f"AVISO: estacoes inesperadas: {contagem}")
    return distintos, sem_waybill, len(fora)


# ---------------------------------------------------------------- main
def _data(texto):
    return datetime.strptime(texto, "%d/%m/%Y").date()


def _buscar_dia_com_retentativa(sessao, dia):
    try:
        return buscar_dia(sessao, dia)
    except Erro as exc:
        if "headers" not in str(exc) and "autenticacao" not in str(exc):
            raise
        log(f"AVISO: {exc} Renovando a sessao e repetindo o dia {dia:%d/%m/%Y}...")
    sessao.preparar()
    return buscar_dia(sessao, dia)


def executar(inicio, fim):
    if not IMILE_LOGIN or not IMILE_SENHA:
        raise Erro("Defina os segredos IMILE_LOGIN e IMILE_SENHA.")
    raw = coleta_io.chave_dados()
    dias = [inicio + timedelta(days=i) for i in range((fim - inicio).days + 1)]
    log(f"{len(dias)} dia(s) a exportar: {inicio:%d/%m/%Y} a {fim:%d/%m/%Y}.")

    resumo, falhas, falhas_iso, resolvidos = [], [], [], []
    performance.congelar(raw, PASTA_SAIDA, log)
    sessao_ok = None
    try:
        garantir_chrome()
        sessao = Sessao(conectar_aba())
        sessao.preparar()
        for dia in dias:
            rotulo = dia.strftime("%d/%m/%Y")
            try:
                t0 = time.perf_counter()
                log(f"=== {rotulo} ===")
                registros = _buscar_dia_com_retentativa(sessao, dia)
                distintos, sem_wb, fora = validar(registros)
                if not registros and dia < date.today() and coleta_io.dia_tem_dados(raw, PASTA_SAIDA, dia):
                    log(f"AVISO {rotulo}: a API devolveu 0 registros, mas o dia ja tinha dados. Mantido.")
                    resolvidos.append(dia.isoformat())
                    continue
                linhas = coleta_io.aplicar_dia(raw, PASTA_SAIDA, dia, registros)
                performance.guardar_bipes(raw, PASTA_SAIDA, dia, registros)
                log(f"{rotulo}: {len(registros)} registros ({linhas} linhas agregadas) em {time.perf_counter() - t0:.1f}s")
                resumo.append((rotulo, len(registros), distintos, sem_wb, fora))
                resolvidos.append(dia.isoformat())
            except Erro as exc:
                log(f"ERRO em {rotulo}: {exc}")
                falhas.append(rotulo)
                falhas_iso.append(dia.isoformat())
        sessao_ok = sessao
        atualizar_performance(raw, sessao, resolvidos)
        sessao.cdp.fechar()
    except Erro as exc:
        log(f"ERRO: {exc}")
        for dia in dias:
            if dia.isoformat() not in resolvidos and dia.isoformat() not in falhas_iso:
                falhas.append(dia.strftime("%d/%m/%Y"))
                falhas_iso.append(dia.isoformat())
    finally:
        if sessao_ok is None:
            atualizar_performance(raw, None)
        meses = coleta_io.atualizar_indice(PASTA_SAIDA, raw, falhas_iso, resolvidos)

    log("---------------- RESUMO ----------------")
    for rotulo, n, distintos, sem_wb, fora in resumo:
        log(f"{rotulo}: {n} registros | {distintos} waybills | {sem_wb} sem waybill | {fora} fora da estacao")
    log(f"Meses publicados: {', '.join(meses)}")
    saida = os.environ.get("GITHUB_OUTPUT")
    if saida:
        with open(saida, "a", encoding="utf-8") as fh:
            fh.write(f"falhas={', '.join(falhas)}\n")
    if falhas:
        log(f"FALHARAM {len(falhas)} dia(s): {', '.join(falhas)}.")
        return 1
    return 0


def _inicio_padrao(hoje):
    """Ontem, ou antes se o indice publicado tiver dias que falharam ou faltaram: assim nenhum dia fica para tras."""
    ini = hoje - timedelta(days=2 if hoje.weekday() == 0 else 1)
    try:
        ix = json.loads((PASTA_SAIDA / "coleta-index.json").read_text())
        pend = [date.fromisoformat(d) for d in ix.get("falhas", []) + ix.get("faltando", [])]
        return min([ini] + pend)
    except Exception:
        return ini


def main():
    hoje = date.today()
    p = argparse.ArgumentParser(description="Exporta coletas do iMile (DS FM WCL) para JSON cifrado.")
    p.add_argument("--inicio", type=_data, default=_inicio_padrao(hoje), help="dd/mm/aaaa (padrao: ontem, ou o dia mais antigo que falhou/faltou)")
    p.add_argument("--fim", type=_data, default=hoje, help="dd/mm/aaaa (padrao: hoje)")
    args = p.parse_args()
    if args.inicio > args.fim:
        sys.exit("ERRO: --inicio e depois de --fim.")
    return executar(args.inicio, args.fim)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Erro as exc:
        sys.exit(f"ERRO: {exc}")
    except KeyboardInterrupt:
        sys.exit("Interrompido.")
