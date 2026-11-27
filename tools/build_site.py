#!/usr/bin/env python3 -I
"""Gera o cabeçalho, rodapé, SEO e CSP das páginas públicas e o conteúdo de index/sobre/serviços/tecnologia.
Uso: python3 -I tools/build_site.py   (rodar na raiz do repositório)"""
import re, json, urllib.parse as U, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
WA_MAIN, WA_COT, WA_VEIC = '5511970134703', '551146101071', '5511949110824'
EMAIL, CNPJ = 'comercial@wcovali.com.br', '53.144.188/0001-08'
END = 'Calçada das Margaridas, 70 - CCA'
IG, LI = 'https://www.instagram.com/wcovalitransportes/', 'https://www.linkedin.com/company/w-covali-transportes/'
def wa(num, txt): return f'https://wa.me/{num}?text={U.quote(txt)}'
WA_URL = wa(WA_MAIN, 'Olá! Vim do site e quero saber mais!')
ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
WAI = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-1 1.2-.4.2-.7.1a8 8 0 0 1-2.4-1.5 9 9 0 0 1-1.6-2c-.2-.3 0-.5.1-.6l.5-.6.3-.5v-.5l-1-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.1 1.1 0 0 0-.8.4 3.4 3.4 0 0 0-1 2.5 5.9 5.9 0 0 0 1.2 3.1 13.5 13.5 0 0 0 5.2 4.6c.7.3 1.3.5 1.7.6a4.2 4.2 0 0 0 1.9.1 3.1 3.1 0 0 0 2-1.4 2.5 2.5 0 0 0 .2-1.4c-.1-.1-.3-.2-.6-.3M12 21.8a9.9 9.9 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.9 9.9 0 1 1 12 21.8m8.4-18.3A11.8 11.8 0 0 0 1.7 17.7L0 24l6.4-1.7a11.8 11.8 0 0 0 5.6 1.4 11.9 11.9 0 0 0 8.4-20.2"/></svg>'
ICO = lambda d: f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>'
I_USER = ICO('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.6-4 4.5-6 8-6s6.4 2 8 6"/>')
I_BLD = ICO('<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16"/><path d="M15 10h4a1 1 0 0 1 1 1v10"/><path d="M8 8h3M8 12h3M8 16h3M3 21h18"/>')
I_BOX = ICO('<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>')
I_ROUTE = ICO('<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16"/>')
I_PIN = ICO('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>')
I_IG = ICO('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/>')
I_LI = ICO('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v6M8 7.5v.01M12 17v-6m0 3c0-2 1.5-3 3-3s2 1 2 3v3"/>')
NAV = [('/', 'Início'), ('/sobre/', 'Sobre nós'), ('/servicos/', 'Soluções'), ('/tecnologia/', 'Rastreio e portais'), ('/trabalhe-conosco/', 'Agregue seu veículo'), ('/contato/', 'Contato')]
CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'"
V = '13'
def head(title, desc, extra=''):
    return f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#2A3280">
<link rel="icon" href="/assets/favicon-32.png" type="image/png" sizes="32x32"><link rel="icon" href="/assets/favicon-192.png" type="image/png" sizes="192x192"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preload" href="/assets/logo-wcovali.webp" as="image" type="image/webp">
<link rel="preload" href="/assets/fonts/sora-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v={V}">
<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="WCovali Transportes">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="/assets/logo-wcovali.png">
{extra}</head>
<body>
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
'''
def header(cur):
    li = ''.join(f'<li><a href="{h}"{" aria-current=page" if h==cur else ""}>{t}</a></li>' for h, t in NAV)
    return f'''<div class="topbar"><div class="wrap"><span><a href="tel:+551146101071">(11) 4610-1071</a><a href="mailto:{EMAIL}">{EMAIL}</a></span><span><a href="{IG}" target="_blank" rel="noopener">Instagram</a><a href="{LI}" target="_blank" rel="noopener">LinkedIn</a><a class="tb-hl" href="/cliente/">Rastreie sua carga</a><a href="/portal/">Acesso do funcionário</a></span></div></div>
<header class="site-header">
<div class="wrap nav">
<a class="brand" href="/" aria-label="WCOVALI Transportes, página inicial"><span class="bchip"><img src="/assets/logo-wcovali.webp" alt="WCOVALI Transportes" width="54" height="55"></span></a>
<ul class="menu" id="menu">{li}</ul>
<div class="nav-actions">
<a class="icon-btn" href="/portal/" aria-label="Área do Funcionário">{I_USER}<span class="tip">Área do Funcionário</span></a>
<a class="icon-btn" href="/cliente/" aria-label="Área do Cliente">{I_BLD}<span class="tip">Área do Cliente</span></a>
<a class="btn btn-primary" href="{wa(WA_COT, 'COTAÇÃO')}" target="_blank" rel="noopener">Cotação</a>
</div>
<button class="menu-toggle" aria-controls="menu" aria-expanded="false" aria-label="Abrir menu"><span></span></button>
</div>
</header>
<main id="conteudo">
'''
def footer():
    return f'''</main>
<footer class="site-footer">
<div class="wrap">
<div class="foot-grid">
<div>
<span class="logo-chip"><img src="/assets/logo-wcovali.webp" alt="WCovali Transportes" width="64" height="65" loading="lazy"></span>
<p>O parceiro ideal para qualquer necessidade em logística.</p>
<p class="soc"><a href="{IG}" target="_blank" rel="noopener" aria-label="Instagram da WCovali">{I_IG}</a><a href="{LI}" target="_blank" rel="noopener" aria-label="LinkedIn da WCovali">{I_LI}</a><a href="{WA_URL}" target="_blank" rel="noopener" aria-label="WhatsApp da WCovali">{WAI}</a></p>
</div>
<div><h4>Empresa</h4><ul><li><a href="/sobre/">Sobre nós</a></li><li><a href="/sobre/#valores">Valores</a></li><li><a href="/servicos/">Nossos serviços</a></li><li><a href="/#duvidas">Dúvidas</a></li><li><a href="/contato/">Fale conosco</a></li></ul></div>
<div><h4>Serviços</h4><ul><li><a href="/servicos/fracionada/">Carga Fracionada</a></li><li><a href="/servicos/fechada/">Cargas Fechadas</a></li><li><a href="/servicos/middle-mile/">Middle Mile</a></li><li><a href="/servicos/last-mile/">Last Mile</a></li><li><a href="/servicos/line-haul/">Line Haul</a></li><li><a href="/servicos/full/">Entregas Full</a></li></ul></div>
<div><h4>Acessos</h4><ul><li><a href="/cliente/">Área do Cliente</a></li><li><a href="/portal/">Área do Funcionário</a></li><li><a href="/trabalhe-conosco/">Agregue seu veículo</a></li><li><a href="/trabalhe-conosco/#talentos">Trabalhe conosco</a></li></ul></div>
<div><h4>Contato</h4><ul><li><a href="tel:+551146101071">(11) 4610-1071</a></li><li><a href="{WA_URL}" target="_blank" rel="noopener">WhatsApp (11) 97013-4703</a></li><li><a href="mailto:{EMAIL}">{EMAIL}</a></li><li>{END}</li></ul></div>
</div>
<div class="foot-bottom"><span>© <span id="ano">2026</span> WCovali Transportes · CNPJ {CNPJ} · Todos os direitos reservados</span><span><a href="/contato/#privacidade">Privacidade e segurança da informação</a></span></div>
</div>
</footer>
<a class="wa-float" href="{WA_URL}" target="_blank" rel="noopener" aria-label="Falar pelo WhatsApp">{WAI}</a>
<script src="/assets/site.js?v={V}" defer></script>
{{extra}}</body>
</html>
'''
def cta(t='Entender sua necessidade é o primeiro passo para uma entrega eficiente.', s='Faça sua cotação agora pelo WhatsApp.'):
    return f'<section class="section"><div class="wrap"><div class="cta"><div><h2>{t}</h2><p>{s}</p></div><div class="actions" style="margin-top:0"><a class="btn btn-primary" href="/contato/">Solicitar proposta</a><a class="btn btn-light" href="{wa(WA_COT,"COTAÇÃO")}" target="_blank" rel="noopener">{WAI} Cotação pelo WhatsApp</a></div></div></div></section>\n'
def hero(k, h1, lead): return f'<section class="page-hero"><div class="wrap"><div class="kicker">{k}</div><h1 style="max-width:20ch">{h1}</h1><p class="lead">{lead}</p></div></section>'
SERV = [
 ('fracionada', 'Carga Fracionada', 'Ideal para pequenas e médias empresas, consolidando cargas de diversos clientes em um único veículo.', 'Quero saber mais sobre transporte de carga fracionada!'),
 ('fechada', 'Cargas Fechadas', 'Transporte exclusivo para grandes volumes, garantindo maior segurança e controle.', 'Quero saber mais sobre cargas fechadas.'),
 ('middle-mile', 'Middle Mile', 'Transporte entre centros de distribuição, otimizando a logística de grandes volumes.', 'Quero saber mais sobre Middle Mile.'),
 ('last-mile', 'Last Mile', 'Entrega final ao consumidor, com foco em agilidade e experiência positiva.', 'Quero saber mais sobre Last Mile.'),
 ('line-haul', 'Line Haul', 'Transporte de longa distância, conectando diferentes regiões do país.', 'Quero saber mais sobre Line Haul.'),
 ('full', 'Entregas Full', 'Solução completa, que inclui coleta, armazenamento, embalagem e entrega.', 'Quero saber mais sobre entregas full.'),
]
VAL = [('Agilidade', 'Entrega rápida e eficiente, superando as expectativas dos clientes.'), ('Confiabilidade', 'Segurança e integridade na gestão de cada carga, do atendimento até a entrega.'), ('Parceria', 'Construção de relacionamentos duradouros com clientes e colaboradores.'), ('Qualidade', 'Excelência em todos os processos, desde o atendimento até a entrega.')]
FAQ = [('Vocês transportam para quais regiões?', 'A WCovali atende todas as regiões de São Paulo! Não importa onde você esteja — zona norte, sul, leste, oeste ou centro — a WCovali Transportes está pronta para te atender.'),
 ('Vocês agregam motoristas?', 'Sim. A WCovali agrega motoristas em São Paulo e atua em todas as regiões da capital, com seriedade e compromisso no transporte.'),
 ('Possuem opção de rastreio?', 'Sim. Você acompanha seu produto desde a coleta até a entrega, com total transparência e segurança em cada etapa do trajeto.'),
 ('Vocês possuem frota própria?', 'Sim. Contamos com veículos próprios para garantir mais controle, agilidade e qualidade nas entregas realizadas em toda São Paulo.')]
FB = [('Braga', 'Atendimento excelente e pontualidade impecável. Serviço de qualidade, recomendo muito a WCovali!'), ('Michelle Chagas', 'Cumpre os prazos, atendimento muito bom e rastreamento do pacote, melhor empresa de transportes!'), ('Kleber De Araujo Lobo', 'Excelente empresa de transportes, é a parceira do meu negócio! A coleta e entrega dos produtos cumprem o prazo.')]
def cards(items, three=False):
    return f'<div class="cards{" three" if three else ""}">' + ''.join(f'<article class="card"{f" id=\"{i[4]}\"" if len(i)>4 else ""}><span class="n">{n:02d}</span><h3>{i[0]}</h3><p>{i[1]}</p>{i[2] if len(i)>2 else ""}</article>' for n, i in enumerate(items, 1)) + '</div>'
def jsonld():
    d = {"@context": "https://schema.org", "@type": "MovingCompany", "name": "WCovali Transportes", "url": "https://wcovali.com.br/", "telephone": "+55 11 4610-1071", "email": EMAIL, "vatID": CNPJ,
         "address": {"@type": "PostalAddress", "streetAddress": END, "addressCountry": "BR"}, "areaServed": "São Paulo, SP", "sameAs": [IG, LI]}
    return '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False) + '</script>\n'
def write(path, html):
    p = R / path; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(html, encoding='utf8')
def page(path, cur, title, desc, body, extra_head='', extra_foot=''):
    write(path, (head(title, desc, extra_head) + header(cur) + body + footer().replace('{extra}', extra_foot)).replace('WCovali', 'WCOVALI'))

# ---------------- INÍCIO ----------------
flow = f'''<div class="flow-card" aria-label="Operação WCovali: da coleta à entrega com rastreio">
<div class="fc-top"><div><div class="fc-eyebrow">OPERAÇÃO WCOVALI</div><div class="fc-title">Da coleta à entrega, com rastreio</div></div><span class="live"><i></i>Operação ativa</span></div>
<div class="fc-flow">
<svg class="track" viewBox="0 0 1000 56" preserveAspectRatio="none" aria-hidden="true"><line x1="125" y1="28" x2="375" y2="28" stroke="#BE1E2D" stroke-width="3" vector-effect="non-scaling-stroke"/><line x1="375" y1="28" x2="875" y2="28" stroke="rgba(255,255,255,.28)" stroke-width="2" stroke-dasharray="7 7" vector-effect="non-scaling-stroke" class="dash"/></svg>
<div class="truck" aria-hidden="true"><svg viewBox="0 0 64 36" aria-hidden="true"><rect x="2" y="4" width="36" height="22" rx="3" fill="#fff"/><rect x="2" y="4" width="36" height="5" rx="2" fill="#F5BBC1"/><path d="M38 11h12.5a3 3 0 0 1 2.5 1.4l6 9.1a3 3 0 0 1 .5 1.6V26a2 2 0 0 1-2 2H38z" fill="#BE1E2D"/><path d="M42 14h8l4 6h-12z" fill="#2A3280"/><rect x="0" y="24" width="60" height="4" rx="2" fill="#2A3280" opacity=".35"/><circle cx="13" cy="28" r="5" fill="#0c1831" stroke="#fff" stroke-width="2"/><circle cx="49" cy="28" r="5" fill="#0c1831" stroke="#fff" stroke-width="2"/></svg></div>
<ol class="fc-steps">
<li><div class="node">{I_BLD}</div><strong>Coleta</strong><span>Retirada no cliente</span></li>
<li><div class="node active">{I_BOX}</div><strong>Transporte</strong><span>Frota própria</span></li>
<li><div class="node">{I_ROUTE}</div><strong>Rastreio</strong><span>Do início ao fim</span></li>
<li><div class="node">{I_PIN}</div><strong>Entrega</strong><span>No destino final</span></li>
</ol></div>
<div class="fc-foot"><span class="seal"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>
<div><small>Compromisso</small><b>Qualidade em cada etapa</b></div><div class="num"><small>Frota</small><b>Própria</b></div><div class="num"><small>Cobertura</small><b>Capital paulista</b></div></div>
</div>'''
import os
def cli_tile(nome, svg=None):
    f = next((x for x in ('svg','png','webp') if (R/f'assets/clientes/{nome.lower().replace(" ","-")}.{x}').exists()), None)
    if f: return f'<li class="client"><img src="/assets/clientes/{nome.lower().replace(" ","-")}.{f}" alt="{nome}" height="30" loading="lazy"></li>'
    if svg: return f'<li class="client"><span class="cl-ic">{svg}</span><span class="cl-n">{nome}</span></li>'
    return f'<li class="client"><span class="cl-n w">{nome}</span></li>'
TT = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>'
CLIENTES = [('Marisa', None), ('TikTok', TT), ('SHEIN', None), ('Nuvemshop', None), ('Kwai', None), ('Estoca', None), ('Olist', None), ('Enjoei', None), ('Frenet', None), ('iMile', None), ('J&amp;T Express', None)]
tiles = ''.join(cli_tile(n, v) for n, v in CLIENTES)
CHIPS = ''.join(f'<a href="/servicos/{i}/">{t}</a>' for i, t, _, _ in SERV)
CYC = ''.join(f'<li>{t}</li>' for _, t, _, _ in SERV + SERV[:1])
home = f'''<section class="hero dark hero-slider" data-i="0" aria-roledescription="carrossel" aria-label="Destaques da WCOVALI"><canvas id="net" data-dark="1" aria-hidden="true"></canvas>
<div class="wrap hs-grid"><div class="hs-copy">
<div class="slide on" role="group" aria-roledescription="slide" aria-label="1 de 3">
<div class="kicker">TRANSPORTADORA PARA E-COMMERCE</div>
<h1><span class="h-a">Logística ágil</span><span class="h-b" aria-hidden="true">em <span class="cycle"><ul>{CYC}</ul></span></span><span class="sr">em carga fracionada, cargas fechadas, Middle Mile, Last Mile, Line Haul e Entregas Full</span></h1>
<p class="lead">Parceiro estratégico de logística do e-commerce brasileiro: coleta, transporte, rastreio e entrega com padrão de qualidade em cada fase.</p>
<nav class="svc-chips" aria-label="Tipos de serviço">{CHIPS}</nav>
<div class="actions"><a class="btn btn-primary" href="{wa(WA_COT,"COTAÇÃO")}" target="_blank" rel="noopener">Fazer cotação {ARROW}</a><a class="btn btn-white" href="/servicos/">Nossas soluções</a></div>
</div>
<div class="slide" role="group" aria-roledescription="slide" aria-label="2 de 3" aria-hidden="true">
<div class="kicker">RASTREIO</div>
<h2 class="h-a">Do início ao fim, <span class="hl2">você acompanha.</span></h2>
<p class="lead">Acompanhe seu produto desde a coleta até a entrega, com total transparência e segurança em cada etapa do trajeto.</p>
<div class="actions"><a class="btn btn-primary" href="/cliente/">Acompanhe sua carga {ARROW}</a><a class="btn btn-white" href="/tecnologia/">Como funciona</a></div>
</div>
<div class="slide" role="group" aria-roledescription="slide" aria-label="3 de 3" aria-hidden="true">
<div class="kicker">FROTA PRÓPRIA</div>
<h2 class="h-a">Toda a capital paulista, <span class="hl2">com veículos próprios.</span></h2>
<p class="lead">Mais controle, agilidade e qualidade nas entregas, com motoristas agregados e equipe identificada.</p>
<div class="actions"><a class="btn btn-primary" href="/trabalhe-conosco/">Agregue seu veículo {ARROW}</a><a class="btn btn-white" href="/contato/">Fale conosco</a></div>
</div>
<div class="hs-ctrl"><button type="button" class="hs-prev" aria-label="Slide anterior">‹</button><span class="hs-dots"><button type="button" aria-label="Ir para o slide 1" aria-current="true"></button><button type="button" aria-label="Ir para o slide 2"></button><button type="button" aria-label="Ir para o slide 3"></button></span><button type="button" class="hs-next" aria-label="Próximo slide">›</button></div>
</div>
<figure class="hs-photo"><img src="/assets/frota.webp" alt="Frota própria WCovali: vans e furgões identificados com a marca" width="2502" height="736" fetchpriority="high" decoding="async"></figure></div>
</section>
<div class="wrap pillars"><ul>{''.join(f'<li><b>{t}</b><span>{d}</span></li>' for t, d in VAL)}</ul></div>

<section class="section after-hero" id="solucao"><div class="wrap">
<div class="section-head"><div><div class="kicker">NOSSA SOLUÇÃO</div><h2>Da coleta à entrega, com rastreio</h2></div><p>Um fluxo simples e acompanhado em cada etapa.</p></div>
<ol class="steps">
<li class="rv"><span class="st-ic">{I_BLD}</span><b>Coleta</b><p>Retirada no cliente, no horário combinado.</p></li>
<li class="rv"><span class="st-ic on">{I_BOX}</span><b>Transporte</b><p>Frota própria, com mais controle e agilidade.</p></li>
<li class="rv"><span class="st-ic">{I_ROUTE}</span><b>Rastreio</b><p>Acompanhamento do início ao fim do trajeto.</p></li>
<li class="rv"><span class="st-ic">{I_PIN}</span><b>Entrega</b><p>No destino final, com qualidade e pontualidade.</p></li>
</ol>
</div></section>
<section class="section soft clients" id="clientes"><div class="wrap">
<div class="section-head"><div><div class="kicker">QUEM CONFIA NA WCOVALI</div><h2>Clientes e parceiros</h2></div><p>Marcas e plataformas do comércio digital que contam com a nossa operação.</p></div></div>
<div class="marq" aria-label="Clientes e parceiros"><ul class="track">{tiles}</ul><ul class="track" aria-hidden="true">{tiles}</ul></div>
</section>
<section class="section" id="frota"><div class="wrap">
<div class="section-head"><div><div class="kicker">FROTA PRÓPRIA</div><h2>Veículos próprios, identificados e sob controle.</h2></div><div><p class="lead">Contamos com veículos próprios para garantir mais controle, agilidade e qualidade nas entregas em toda São Paulo, além de motoristas agregados.</p><div class="actions"><a class="btn btn-primary" href="/trabalhe-conosco/">Agregue seu veículo {ARROW}</a></div></div></div>
<figure class="fleet-photo"><img src="/assets/frota.webp" alt="Frota própria WCovali: vans e furgões identificados com a marca" width="2502" height="736" loading="lazy" decoding="async"><figcaption><span class="hp-name">WCOVALI</span><span class="hp-sub">TRANSPORTES</span><ul class="hp-chips"><li>Todas as regiões da capital</li><li>Rastreio da coleta à entrega</li><li>Equipe identificada</li></ul></figcaption></figure>
</div></section>
<section class="section soft" id="solucoes"><div class="wrap">
<div class="section-head"><div><div class="kicker">NOSSAS SOLUÇÕES</div><h2>O parceiro ideal para qualquer necessidade em logística</h2></div><p>Do pequeno lote à operação completa de e-commerce.</p></div>
{cards([(t, d, f'<a class="more" href="/servicos/{i}/">Saiba mais {ARROW}</a>') for i, t, d, _ in SERV])}
</div></section>
<section class="section dark-sec" id="cultura"><div class="wrap">
<div class="section-head"><div><div class="kicker">CULTURA E PROFISSIONALISMO</div><h2>Compromisso que se vê em cada entrega.</h2></div><p>Atendimento de alta qualidade, acompanhamento do rastreamento e excelência em todos os serviços.</p></div>
{cards(VAL)}
</div></section>
<section class="section"><div class="wrap">
<div class="section-head"><div><div class="kicker">ÁREAS DE ACESSO</div><h2>Cada pessoa no seu lugar, com segurança.</h2></div><p>Clientes acompanham coletas e indicadores; funcionários operam o dia a dia; motoristas podem se agregar.</p></div>
<div class="portal-links">
<a class="portal-link" href="/cliente/"><div><small>Acesso com login</small><b>Área do Cliente</b><span>Coletas, previsão, status e indicadores da sua operação.</span></div><span class="arrow">{ARROW}</span></a>
<a class="portal-link" href="/portal/"><div><small>Acesso com login</small><b>Área do Funcionário</b><span>Operação, performance, previsão, financeiro e avisos.</span></div><span class="arrow">{ARROW}</span></a>
<a class="portal-link" href="/trabalhe-conosco/"><div><small>Parcerias</small><b>Agregue seu veículo</b><span>Cadastre-se para rodar com a WCovali em São Paulo.</span></div><span class="arrow">{ARROW}</span></a>
</div></div></section>
<section class="section soft" id="feedbacks"><div class="wrap">
<div class="section-head"><div><div class="kicker">FEEDBACKS</div><h2>Quem já é cliente recomenda</h2></div><p>Avaliações de clientes no Google.</p></div>
<div class="cards three">{''.join(f'<figure class="card quote"><blockquote>“{q}”</blockquote><figcaption>{n}</figcaption></figure>' for n, q in FB)}</div>
</div></section>
<section class="section" id="duvidas"><div class="wrap">
<div class="section-head"><div><div class="kicker">PERGUNTAS FREQUENTES</div><h2>Dúvidas</h2></div><p>Não achou o que procurava? Fale com a gente.</p></div>
<div class="faq">{''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in FAQ)}</div>
</div></section>
{cta()}'''
page('index.html', '/', 'WCovali Transportes | A transportadora que o seu negócio pode confiar', 'Carga fracionada, cargas fechadas, Middle Mile, Last Mile, Line Haul e Entregas Full em São Paulo, com frota própria e rastreio da coleta à entrega.', home, jsonld())
# ---------------- SOBRE ----------------
sobre = hero('SOBRE NÓS', 'Logística ágil e confiável para o e-commerce brasileiro.', 'Conectamos marcas e consumidores com soluções personalizadas e inovadoras, cuidando de cada fase do transporte.') + f'''<section class="section"><div class="wrap split" style="align-items:start">
<div><div class="kicker">QUEM SOMOS</div><h2>Qualidade da coleta até a entrega no destino.</h2></div>
<div class="prose"><p>A WCovali tem como objetivo ser o parceiro estratégico de logística mais ágil e confiável do e-commerce brasileiro, conectando marcas e consumidores com soluções personalizadas e inovadoras.</p><p>Priorizamos os padrões de qualidade em cada fase do transporte, começando pela coleta até a entrega do produto no seu destino. Nosso foco está em oferecer atendimento de alta qualidade, acompanhar o rastreamento e assegurar a excelência em todos os serviços.</p><p>Atendemos todas as regiões da capital paulista com frota própria e motoristas agregados.</p></div>
</div></section>
<section class="section soft" id="valores"><div class="wrap"><div class="section-head"><div><div class="kicker">VALORES</div><h2>O que nos move</h2></div></div>{cards(VAL)}</div></section>
<section class="section"><div class="wrap"><div class="coverage">{I_PIN}<div><b>Cobertura</b><p style="color:var(--slate)">Zonas norte, sul, leste, oeste e centro da cidade de São Paulo.</p></div></div></div></section>
{cta()}'''
page('sobre/index.html', '/sobre/', 'Sobre nós | WCovali Transportes', 'Conheça a WCovali Transportes: valores, missão e cobertura em todas as regiões da capital paulista.', sobre)
# ---------------- SERVIÇOS ----------------
serv = hero('NOSSAS SOLUÇÕES', 'O parceiro ideal para qualquer necessidade em logística.', 'Seis soluções para diferentes volumes, prazos e perfis de operação.') + '<section class="section"><div class="wrap">' + cards([(t, d, f'<a class="more" href="/servicos/{i}/">Saiba mais {ARROW}</a>', None, i) for i, t, d, m in SERV]) + '</div></section>\n' + cta()
page('servicos/index.html', '/servicos/', 'Soluções logísticas | WCovali Transportes', 'Carga Fracionada, Cargas Fechadas, Middle Mile, Last Mile, Line Haul e Entregas Full com a WCovali Transportes.', serv)
# ---------------- RASTREIO E PORTAIS ----------------
tec = hero('RASTREIO E PORTAIS', 'Transparência do início ao fim.', 'Acompanhe a coleta até a entrega e acesse informações da operação em ambientes organizados e protegidos.') + '<section class="section"><div class="wrap">' + cards([
 ('Rastreio ponta a ponta', 'Acompanhe seu produto desde a coleta até a entrega, com total transparência e segurança em cada etapa.'),
 ('Área do Cliente', 'Previsão, volume coletado, próxima janela e situação operacional, em um só lugar. <a class="more" href="/cliente/">Acessar ' + ARROW + '</a>'),
 ('Área do Funcionário', 'Torre de controle com operação, performance, previsão, financeiro e comunicados para a equipe. <a class="more" href="/portal/">Acessar ' + ARROW + '</a>'),
 ('Segurança da informação', 'Dados do portal criptografados (AES-GCM), sessões que expiram no fim do dia e bloqueio temporário após tentativas de senha erradas.')]) + '</div></section>\n' + cta()
page('tecnologia/index.html', '/tecnologia/', 'Rastreio e portais | WCovali Transportes', 'Rastreio da coleta à entrega, Área do Cliente e Área do Funcionário com segurança da informação.', tec)
# ---------------- FORNECEDOR -> CLIENTE ----------------
write('fornecedor/index.html', head('Área do Cliente | WCovali Transportes', 'Redirecionando para a Área do Cliente.', '<meta http-equiv="refresh" content="0; url=/cliente/">\n<meta name="robots" content="noindex">\n') + '<main id="conteudo"><section class="section"><div class="wrap"><p class="lead">A Área do Fornecedor agora é a <a href="/cliente/"><b>Área do Cliente</b></a>. Redirecionando…</p></div></section></main>\n</body>\n</html>\n')

# ---------------- páginas com formulário: troca só moldura ----------------
def reframe(path, cur, title, desc, subs):
    s = (R / path).read_text(encoding='utf8')
    m = re.search(r'<main id="conteudo">([\s\S]*?)</main>', s)
    body = m.group(1)
    for a, b in subs: body = body.replace(a, b)
    body = re.sub(r'<section class="section"><div class="wrap"><div class="cta">[\s\S]*?</section>\s*$', '', body.rstrip()) + '\n' + cta()
    page(path, cur, title, desc, '<main id="conteudo">'.replace('<main id="conteudo">', '') + body)

# contato: reescrito (campos do site atual da WCovali + dados de empresa)
opts = ''.join(f'<option>{t}</option>' for _, t, _, _ in SERV)
contato = hero('FALE CONOSCO', 'Vamos conversar!', 'Entender sua necessidade é o primeiro passo para uma entrega eficiente. Faça sua cotação agora pelo WhatsApp.') + f'''<section class="section"><div class="wrap split contact-split">
<div class="contact-side"><div><div class="kicker">ATENDIMENTO</div><h2>Agilidade, segurança e compromisso.</h2><p class="lead" style="margin-top:14px">A WCovali Transportes está pronta para atender você.</p></div>
<div class="contact-item"><small>Cotação e WhatsApp</small><a href="{wa(WA_COT,'COTAÇÃO')}" target="_blank" rel="noopener">(11) 4610-1071</a><a href="{WA_URL}" target="_blank" rel="noopener">(11) 97013-4703</a></div>
<div class="contact-item"><small>E-mail</small><a href="mailto:{EMAIL}">{EMAIL}</a></div>
<div class="contact-item"><small>Endereço</small><p style="color:var(--slate)">{END}</p></div>
<div class="contact-item" id="privacidade"><small>Seus dados protegidos</small><p style="color:var(--slate)">As informações enviadas são usadas somente para o atendimento. Nada é armazenado neste site: a mensagem abre no WhatsApp para você revisar e enviar.</p></div></div>
<div class="form-card"><form class="form" data-wa="Cotação - site WCovali" data-num="{WA_COT}">
<div class="field"><label for="c-nome">Nome</label><input id="c-nome" name="nome" required autocomplete="name" maxlength="80"></div>
<div class="field"><label for="c-mail">E-mail</label><input id="c-mail" name="email" type="email" required autocomplete="email" maxlength="120"></div>
<div class="field"><label for="c-tel">Telefone</label><input id="c-tel" name="telefone" type="tel" required autocomplete="tel" maxlength="20"></div>
<div class="field"><label for="c-serv">Qual serviço você precisa?</label><select id="c-serv" name="servico" required><option value="">Selecione</option>{opts}</select></div>
<div class="field full"><label for="c-msg">Deixe sua mensagem</label><textarea id="c-msg" name="mensagem" required maxlength="600"></textarea></div>
<div class="full"><button class="btn btn-primary" type="submit">Enviar pelo WhatsApp {ARROW}</button><p class="form-note">Ao enviar, a conversa abre no WhatsApp oficial da WCovali para confirmação.</p></div>
</form></div>
</div></section>
''' + cta('Prefere falar agora?', 'Chame a WCovali pelo WhatsApp.')
page('contato/index.html', '/contato/', 'Fale conosco | WCovali Transportes', 'Peça sua cotação pelo WhatsApp: carga fracionada, cargas fechadas, Middle Mile, Last Mile, Line Haul e Entregas Full.', contato)
reframe('trabalhe-conosco/index.html', '/trabalhe-conosco/', 'Agregue seu veículo e trabalhe conosco | WCovali Transportes', 'Agregue seu veículo à WCovali em São Paulo ou envie sua candidatura ao banco de talentos.', [
 ('GETLOG', 'WCovali'), ('TRABALHE CONOSCO', 'AGREGUE SEU VEÍCULO'), ('Faça parte de uma logística em movimento.', 'Agregue seu veículo e faça parte da WCovali.'),
 ('data-wa="Candidatura operacional', f'data-num="{WA_VEIC}" data-wa="Agregar veículo / candidatura operacional'),
 ('<div class="kicker">BANCO DE TALENTOS</div>', '<div class="kicker" id="talentos">BANCO DE TALENTOS</div>'),
 ('Atuação em São Paulo e região', 'Atuação em toda a capital paulista')])
page('404.html', '', 'Página não encontrada | WCovali Transportes', 'A página que você procura não foi encontrada.', hero('ERRO 404', 'Página não encontrada.', 'O endereço pode ter mudado. Volte ao início ou fale com a gente.') + '<section class="section"><div class="wrap"><div class="actions"><a class="btn btn-primary" href="/">Voltar ao início</a><a class="btn btn-ghost" href="/contato/">Fale conosco</a></div></div></section>')

# uma página por serviço
for i, t, d, m in SERV:
    outros = ''.join(f'<li><a href="/servicos/{j}/">{u}</a></li>' for j, u, _, _ in SERV if j != i)
    body = hero('SOLUÇÕES', t, d) + f'''<section class="section"><div class="wrap split" style="align-items:start">
<div><div class="kicker">COMO ATENDEMOS</div><h2>Do pedido à entrega, com rastreio.</h2></div>
<div class="prose"><p>{d}</p><p>A WCovali atende todas as regiões da capital paulista, com frota própria, motoristas agregados e acompanhamento do início ao fim do trajeto.</p>
<div class="actions"><a class="btn btn-primary" href="{wa(WA_MAIN, "Olá! " + m)}" target="_blank" rel="noopener">{WAI} Falar sobre {t}</a><a class="btn btn-ghost" href="/contato/">Pedir proposta</a></div></div>
</div></section>
<section class="section soft"><div class="wrap"><div class="section-head"><div><div class="kicker">OUTRAS SOLUÇÕES</div><h2>Conheça também</h2></div></div><ul class="feature-list">{outros}</ul></div></section>
''' + cta()
    page(f'servicos/{i}/index.html', '/servicos/', f'{t} | WCovali Transportes', d, body)
