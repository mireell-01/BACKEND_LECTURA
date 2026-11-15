"""
Portadas ilustradas de los cuentos de LectoAventura (estilo libro infantil, vectorial).
Cada portada muestra a los personajes del cuento en su momento clave. Genera SVG de 1200x800;
scripts/arte/render-portadas.ps1 las convierte a imagen y scripts/aplicar-portadas.cjs las publica.
Uso: python scripts/arte/portadas.py <carpeta_salida>
"""
import math, os, sys

W, H = 1200, 800
ESCALA_NINO = 1.42  # los niños son los protagonistas: grandes y cerca
PIELES = {'clara': '#F6CFAE', 'media': '#E0A47A', 'morena': '#B97A52', 'oscura': '#8A5634'}
CABELLO = {'negro': '#2B1B17', 'castano': '#5A3520', 'cobrizo': '#A0522D'}


def grad(id_, c1, c2, vertical=True):
    xy = 'x1="0" y1="0" x2="0" y2="1"' if vertical else 'x1="0" y1="0" x2="1" y2="0"'
    return f'<linearGradient id="{id_}" {xy}><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient>'


def defs(*extra):
    base = [
        grad('dia', '#7CC8FF', '#E6F6FF'), grad('amanecer', '#FF9F7A', '#FFE7B0'), grad('noche', '#0E1440', '#2E2A6B'),
        grad('lluvia', '#8C9BB5', '#D7DEEA'), grad('pasto', '#86DB5C', '#5CB845'), grad('agua', '#5EC4F0', '#2C8FD6'),
        grad('muro', '#FFF3DC', '#FBE3BC'), grad('piso', '#E7C49B', '#D4A876'), grad('madera', '#B9814E', '#94603A'),
        '<filter id="sombra" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#2B1B4F" flood-opacity=".22"/></filter>',
        '<radialGradient id="brillo"><stop offset="0" stop-color="#FFF8B0"/><stop offset="1" stop-color="#FFF8B0" stop-opacity="0"/></radialGradient>',
        '<radialGradient id="sol"><stop offset="0" stop-color="#FFF6B8"/><stop offset=".55" stop-color="#FFD84D"/><stop offset="1" stop-color="#FFD84D" stop-opacity="0"/></radialGradient>',
    ]
    return '<defs>' + ''.join(base) + ''.join(extra) + '</defs>'


def svg(contenido, *extra_defs):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{defs(*extra_defs)}{contenido}</svg>'


# ---------- Fondos ----------
def cielo(tipo='dia'):
    return f'<rect width="{W}" height="{H}" fill="url(#{tipo})"/>'


def sol(x, y, r=70):
    return f'<circle cx="{x}" cy="{y}" r="{r * 1.9}" fill="url(#sol)"/><circle cx="{x}" cy="{y}" r="{r * .62}" fill="#FFE45C"/>'


def nube(x, y, s=1.0, color='#FFFFFF', op=1):
    return (f'<g transform="translate({x},{y}) scale({s})" fill="{color}" opacity="{op}">'
            '<ellipse cx="0" cy="0" rx="62" ry="30"/><circle cx="-30" cy="-12" r="30"/><circle cx="12" cy="-26" r="38"/><circle cx="46" cy="-8" r="26"/></g>')


def colinas(y=560, c1='#9BE07A', c2='#6CC453'):
    return (f'<path d="M0 {y} Q 220 {y - 120} 470 {y - 30} T 900 {y - 50} T 1200 {y - 90} V {H} H 0 Z" fill="{c1}"/>'
            f'<path d="M0 {y + 60} Q 300 {y - 20} 620 {y + 40} T 1200 {y + 10} V {H} H 0 Z" fill="{c2}"/>')


def arbol(x, y, s=1.0, copa='#4FB34A', copa2='#3E9A3B'):
    return (f'<g transform="translate({x},{y}) scale({s})"><rect x="-12" y="-70" width="24" height="80" rx="8" fill="#8B5A35"/>'
            f'<circle cx="0" cy="-110" r="62" fill="{copa2}"/><circle cx="-34" cy="-92" r="44" fill="{copa}"/><circle cx="30" cy="-128" r="46" fill="{copa}"/>'
            f'<circle cx="18" cy="-86" r="38" fill="{copa}"/></g>')


def flores(xs, y, colores=('#FF6FA5', '#FFD447', '#FFFFFF', '#B07CFF')):
    out = []
    for k, x in enumerate(xs):
        c = colores[k % len(colores)]
        out.append(f'<g transform="translate({x},{y + (k % 3) * 9})"><line x1="0" y1="0" x2="0" y2="18" stroke="#3E9A3B" stroke-width="3"/>'
                   + ''.join(f'<circle cx="{6 * math.cos(a)}" cy="{6 * math.sin(a)}" r="5" fill="{c}"/>' for a in [i * math.pi / 2.5 for i in range(5)])
                   + '<circle r="3.5" fill="#FFB020"/></g>')
    return ''.join(out)


def interior(pared='url(#muro)', piso_y=560):
    tablas = ''.join(f'<line x1="{x}" y1="{piso_y}" x2="{x - 120}" y2="{H}" stroke="#C99A68" stroke-width="3" opacity=".5"/>' for x in range(80, 1400, 150))
    return (f'<rect width="{W}" height="{piso_y}" fill="{pared}"/><rect y="{piso_y}" width="{W}" height="{H - piso_y}" fill="url(#piso)"/>{tablas}'
            f'<rect y="{piso_y - 8}" width="{W}" height="12" fill="#E2B985"/>')


def ventana(x, y, w, h, vista='dia'):
    return (f'<g filter="url(#sombra)"><rect x="{x - 10}" y="{y - 10}" width="{w + 20}" height="{h + 20}" rx="12" fill="#FFFFFF"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="url(#{vista})"/>'
            f'<line x1="{x + w / 2}" y1="{y}" x2="{x + w / 2}" y2="{y + h}" stroke="#FFFFFF" stroke-width="8"/>'
            f'<line x1="{x}" y1="{y + h / 2}" x2="{x + w}" y2="{y + h / 2}" stroke="#FFFFFF" stroke-width="8"/></g>')


def estante(x, y, w=230, h=300, color='#C0844E', etiqueta=None):
    libros = []
    cols = ['#FF6B6B', '#4DABF7', '#FFD43B', '#69DB7C', '#B197FC', '#FF922B', '#20C997']
    for fila in range(3):
        bx = x + 14
        k = fila * 3
        while bx < x + w - 30:
            bw = 16 + (k * 7) % 14
            bh = 60 + (k * 13) % 26
            libros.append(f'<rect x="{bx}" y="{y + 16 + fila * 95 + (82 - bh)}" width="{bw}" height="{bh}" rx="3" fill="{cols[k % len(cols)]}"/>')
            bx += bw + 4
            k += 1
    et = f'<rect x="{x + w / 2 - 50}" y="{y - 46}" width="100" height="34" rx="10" fill="{etiqueta}"/>' if etiqueta else ''
    return (f'<g filter="url(#sombra)">{et}<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{color}"/>'
            + ''.join(f'<rect x="{x + 8}" y="{y + 8 + f * 95}" width="{w - 16}" height="86" rx="5" fill="#8A5A33"/>' for f in range(3))
            + ''.join(libros) + '</g>')


# ---------- Personajes ----------
def nino(x, y, s=1.0, piel='media', pelo='negro', peinado='corto', ropa='#4DABF7', pantalon='#3B5BDB',
         mano_i=(-52, -100), mano_d=(52, -100), boca='sonrisa', voltear=False, falda=False, detras='', delante='', mirar=0):
    """Niño o niña en estilo libro infantil. Coordenadas locales: pies en (0,0); la cabeza queda cerca de y=-215."""
    P = PIELES[piel]
    C = CABELLO[pelo]
    s *= ESCALA_NINO
    sx = -s if voltear else s
    g = [f'<g transform="translate({x},{y}) scale({sx},{s})">', '<ellipse cx="0" cy="4" rx="54" ry="11" fill="#2B1B4F" opacity=".16"/>', detras]
    if peinado == 'largo':
        g.append(f'<path d="M-50 -228 Q-58 -150 -40 -142 L40 -142 Q58 -150 50 -228 Z" fill="{C}"/>')
    if peinado == 'cola':
        g.append(f'<ellipse cx="50" cy="-210" rx="20" ry="38" fill="{C}" transform="rotate(25 50 -210)"/>')
    # piernas y zapatos
    if falda:
        g.append(f'<rect x="-24" y="-92" width="17" height="88" rx="8" fill="{P}"/><rect x="7" y="-92" width="17" height="88" rx="8" fill="{P}"/>')
    else:
        g.append(f'<rect x="-27" y="-96" width="23" height="92" rx="10" fill="{pantalon}"/><rect x="4" y="-96" width="23" height="92" rx="10" fill="{pantalon}"/>')
    g.append('<ellipse cx="-18" cy="-4" rx="18" ry="9" fill="#3A2A4A"/><ellipse cx="18" cy="-4" rx="18" ry="9" fill="#3A2A4A"/>')
    # brazos (detrás del cuerpo cuando bajan)
    def brazo(hombro, mano):
        hx, hy = hombro
        mx, my = mano
        cx, cy = (hx + mx) / 2 + (8 if mx > 0 else -8), (hy + my) / 2 + 10
        return (f'<path d="M{hx} {hy} Q{cx} {cy} {mx} {my}" stroke="{ropa}" stroke-width="20" fill="none" stroke-linecap="round"/>'
                f'<circle cx="{mx}" cy="{my}" r="11.5" fill="{P}"/>')
    # torso
    if falda:
        g.append(f'<path d="M-36 -176 Q0 -186 36 -176 L48 -88 Q0 -76 -48 -88 Z" fill="{ropa}"/><path d="M-48 -100 L48 -100 L56 -78 Q0 -66 -56 -78 Z" fill="{pantalon}"/>')
    else:
        g.append(f'<rect x="-38" y="-178" width="76" height="92" rx="24" fill="{ropa}"/>')
    g.append(brazo((-30, -166), mano_i))
    g.append(brazo((30, -166), mano_d))
    # cabeza
    g.append(f'<g transform="rotate({mirar} 0 -215)">')
    g.append(f'<circle cx="-46" cy="-212" r="10" fill="{P}"/><circle cx="46" cy="-212" r="10" fill="{P}"/>')
    g.append(f'<circle cx="0" cy="-214" r="47" fill="{P}"/>')
    if peinado in ('corto', 'cola', 'largo', 'coletas'):
        g.append(f'<path d="M-49 -214 Q-52 -268 0 -268 Q52 -268 49 -214 Q30 -240 6 -236 Q-18 -232 -28 -246 Q-36 -226 -49 -214 Z" fill="{C}"/>')
    if peinado == 'rizado':
        g.append(''.join(f'<circle cx="{38 * math.cos(a)}" cy="{-226 + 34 * math.sin(a) * .9}" r="17" fill="{C}"/>' for a in [math.pi * (1.0 + i / 7) for i in range(8)]))
    if peinado == 'coletas':
        g.append(f'<circle cx="-56" cy="-236" r="17" fill="{C}"/><circle cx="56" cy="-236" r="17" fill="{C}"/>'
                 f'<circle cx="-46" cy="-246" r="6" fill="#FF6FA5"/><circle cx="46" cy="-246" r="6" fill="#FF6FA5"/>')
    # cara
    g.append('<ellipse cx="-16" cy="-212" rx="6" ry="7.5" fill="#2B1B2F"/><ellipse cx="16" cy="-212" rx="6" ry="7.5" fill="#2B1B2F"/>'
             '<circle cx="-14" cy="-215" r="2.2" fill="#FFF"/><circle cx="18" cy="-215" r="2.2" fill="#FFF"/>'
             '<circle cx="-29" cy="-196" r="8" fill="#FF8FA3" opacity=".45"/><circle cx="29" cy="-196" r="8" fill="#FF8FA3" opacity=".45"/>')
    if boca == 'sonrisa':
        g.append('<path d="M-13 -195 Q0 -183 13 -195" stroke="#7A2E2E" stroke-width="4" fill="none" stroke-linecap="round"/>')
    elif boca == 'feliz':
        g.append('<path d="M-15 -197 Q0 -176 15 -197 Z" fill="#8E2F3A"/><path d="M-9 -186 Q0 -181 9 -186" stroke="#FF8FA3" stroke-width="4" fill="none"/>')
    elif boca == 'oh':
        g.append('<ellipse cx="0" cy="-190" rx="7" ry="8" fill="#8E2F3A"/>')
    elif boca == 'pensando':
        g.append('<path d="M-10 -191 L10 -193" stroke="#7A2E2E" stroke-width="4" stroke-linecap="round"/>')
    g.append('</g>')
    g.append(delante)
    g.append('</g>')
    return ''.join(g)


def perro(x, y, s=1.0, color='#E8A35C', voltear=False, cola_arriba=True):
    s *= 1.3
    sx = -s if voltear else s
    return (f'<g transform="translate({x},{y}) scale({sx},{s})"><ellipse cx="0" cy="4" rx="70" ry="12" fill="#2B1B4F" opacity=".15"/>'
            f'<path d="M60 -60 Q95 {"-110" if cola_arriba else "-50"} 88 {"-120" if cola_arriba else "-40"}" stroke="{color}" stroke-width="14" fill="none" stroke-linecap="round"/>'
            f'<ellipse cx="10" cy="-50" rx="64" ry="38" fill="{color}"/><rect x="-40" y="-30" width="18" height="34" rx="8" fill="{color}"/><rect x="40" y="-30" width="18" height="34" rx="8" fill="{color}"/>'
            f'<circle cx="-50" cy="-88" r="36" fill="{color}"/><ellipse cx="-74" cy="-78" rx="18" ry="14" fill="#F6D2A8"/>'
            f'<ellipse cx="-30" cy="-112" rx="13" ry="24" fill="#B9733A" transform="rotate(25 -30 -112)"/><ellipse cx="-72" cy="-110" rx="12" ry="22" fill="#B9733A" transform="rotate(-25 -72 -110)"/>'
            '<circle cx="-58" cy="-94" r="5.5" fill="#2B1B2F"/><circle cx="-38" cy="-94" r="5.5" fill="#2B1B2F"/><circle cx="-56" cy="-96" r="1.8" fill="#FFF"/><circle cx="-36" cy="-96" r="1.8" fill="#FFF"/>'
            '<ellipse cx="-84" cy="-82" rx="7" ry="5.5" fill="#2B1B2F"/><path d="M-80 -70 Q-72 -64 -64 -70" stroke="#7A2E2E" stroke-width="3" fill="none"/></g>')


def ardilla(x, y, s=1.0, voltear=False):
    s *= 1.3
    sx = -s if voltear else s
    c = '#E07B39'
    return (f'<g transform="translate({x},{y}) scale({sx},{s})"><ellipse cx="0" cy="4" rx="44" ry="9" fill="#2B1B4F" opacity=".15"/>'
            f'<path d="M24 -10 Q90 -40 60 -110 Q40 -150 10 -120 Q40 -100 30 -60 Z" fill="{c}"/><path d="M34 -40 Q70 -60 52 -104" stroke="#F4A261" stroke-width="10" fill="none"/>'
            f'<ellipse cx="-4" cy="-38" rx="30" ry="38" fill="{c}"/><ellipse cx="-8" cy="-30" rx="16" ry="24" fill="#FFE1C2"/>'
            f'<circle cx="-14" cy="-86" r="26" fill="{c}"/><path d="M-30 -104 L-26 -128 L-14 -108 Z" fill="{c}"/><path d="M0 -106 L6 -128 L12 -104 Z" fill="{c}"/>'
            '<circle cx="-24" cy="-90" r="4.5" fill="#2B1B2F"/><circle cx="-6" cy="-90" r="4.5" fill="#2B1B2F"/><circle cx="-22" cy="-92" r="1.5" fill="#FFF"/><circle cx="-4" cy="-92" r="1.5" fill="#FFF"/>'
            '<ellipse cx="-16" cy="-76" rx="4" ry="3" fill="#2B1B2F"/><path d="M-22 -70 Q-16 -66 -10 -70" stroke="#7A2E2E" stroke-width="2.5" fill="none"/></g>')


def pajaro(x, y, s=1.0, color='#C8763A', voltear=False):
    sx = -s if voltear else s
    return (f'<g transform="translate({x},{y}) scale({sx},{s})"><ellipse cx="0" cy="0" rx="26" ry="20" fill="{color}"/><circle cx="-20" cy="-16" r="14" fill="{color}"/>'
            f'<path d="M-34 -16 L-46 -12 L-34 -10 Z" fill="#F2A23A"/><circle cx="-24" cy="-19" r="3" fill="#2B1B2F"/><path d="M14 -6 Q34 -14 40 2 Q24 4 14 2 Z" fill="#A55E2B"/>'
            '<path d="M-6 -2 Q6 -14 18 -4" stroke="#A55E2B" stroke-width="5" fill="none"/><line x1="-4" y1="18" x2="-6" y2="28" stroke="#6B4A2B" stroke-width="3"/><line x1="6" y1="18" x2="6" y2="28" stroke="#6B4A2B" stroke-width="3"/></g>')


def luciernaga(x, y, r=7):
    return f'<circle cx="{x}" cy="{y}" r="{r * 3.2}" fill="url(#brillo)"/><circle cx="{x}" cy="{y}" r="{r * .55}" fill="#FFF7A8"/>'


def libro(x, y, w=60, h=44, color='#FF6B6B', rot=0, abierto=False):
    if abierto:
        return (f'<g transform="translate({x},{y}) rotate({rot})"><path d="M0 0 Q-{w / 2} -10 -{w} 0 L-{w} {h} Q-{w / 2} {h - 10} 0 {h} Z" fill="#FFFFFF" stroke="{color}" stroke-width="4"/>'
                f'<path d="M0 0 Q{w / 2} -10 {w} 0 L{w} {h} Q{w / 2} {h - 10} 0 {h} Z" fill="#FFFFFF" stroke="{color}" stroke-width="4"/>'
                + ''.join(f'<line x1="-{w - 10}" y1="{10 + i * 9}" x2="-10" y2="{8 + i * 9}" stroke="#C9C2DD" stroke-width="3"/><line x1="10" y1="{8 + i * 9}" x2="{w - 10}" y2="{10 + i * 9}" stroke="#C9C2DD" stroke-width="3"/>' for i in range(3))
                + '</g>')
    return f'<g transform="translate({x},{y}) rotate({rot})"><rect x="{-w / 2}" y="{-h / 2}" width="{w}" height="{h}" rx="5" fill="{color}"/><rect x="{-w / 2 + 6}" y="{-h / 2}" width="6" height="{h}" fill="#FFFFFF" opacity=".45"/></g>'


def gotas(n=70, color='#E8F1FF', techo=None):
    """Lluvia; con techo=(x1, x2, y) no cae debajo del techo (ahí los niños están secos)."""
    out = []
    for k in range(n):
        x = (k * 97) % W
        y = (k * 53) % 560
        if techo and techo[0] - 10 <= x <= techo[1] + 10 and y + 26 >= techo[2]:
            continue
        out.append(f'<line x1="{x}" y1="{y}" x2="{x - 8}" y2="{y + 26}" stroke="{color}" stroke-width="3" stroke-linecap="round" opacity=".75"/>')
    return ''.join(out)


def arcoiris(cx, cy, r):
    cols = ['#FF6B6B', '#FF922B', '#FFD43B', '#69DB7C', '#4DABF7', '#9775FA']
    return ''.join(f'<path d="M{cx - r + k * 14} {cy} A{r - k * 14} {r - k * 14} 0 0 1 {cx + r - k * 14} {cy}" stroke="{c}" stroke-width="14" fill="none" opacity=".85"/>' for k, c in enumerate(cols))


# ---------- Portadas ----------
def p_semilla():
    return svg(cielo() + sol(1020, 140) + nube(250, 130, 1.1) + nube(700, 90, .8) +
               arbol(120, 520, 1.3) + arbol(1080, 500, 1.4, '#62C455', '#4A9E3F') + arbol(960, 540, 1.0) + colinas(520) +
               '<path d="M420 800 Q520 640 600 600 Q680 560 760 540" stroke="#E9C88E" stroke-width="80" fill="none" stroke-linecap="round" opacity=".9"/>' +
               flores(range(40, 1200, 70), 700) +
               '<ellipse cx="640" cy="700" rx="70" ry="18" fill="#7A4A2A"/><path d="M610 640 Q606 600 612 584" stroke="#3E9A3B" stroke-width="6" fill="none"/>'
               '<ellipse cx="626" cy="584" rx="20" ry="11" fill="#5CC14A" transform="rotate(-25 626 584)"/><ellipse cx="596" cy="590" rx="16" ry="9" fill="#6DD45A" transform="rotate(25 596 590)"/>' +
               nino(420, 790, 1.15, 'morena', 'negro', 'coletas', '#FF6FA5', '#7048E8', mano_i=(-40, -110), mano_d=(80, -86), boca='feliz', falda=True, mirar=8,
                    delante='<g transform="translate(96,-90)"><path d="M0 0 L40 0 L48 22 L-6 22 Z" fill="#4DABF7"/><path d="M40 4 Q60 -4 70 10" stroke="#4DABF7" stroke-width="7" fill="none"/>'
                            '<line x1="66" y1="16" x2="78" y2="40" stroke="#8FD3FF" stroke-width="4"/><line x1="72" y1="14" x2="88" y2="34" stroke="#8FD3FF" stroke-width="4"/></g>') +
               ardilla(820, 760, 1.25, voltear=True))


def p_faro(colina=False):
    estrellas = ''.join(f'<circle cx="{(k * 131) % W}" cy="{(k * 71) % 380}" r="{1.5 + (k % 3)}" fill="#FFFFFF" opacity=".8"/>' for k in range(60))
    mar = '<rect y="520" width="1200" height="280" fill="#1B3A7A"/>' + ''.join(f'<path d="M{x} {560 + (x // 50) % 4 * 30} q20 -10 40 0" stroke="#3B6BC4" stroke-width="4" fill="none"/>' for x in range(0, 1200, 90))
    barcos = ('<g transform="translate(130,610)"><path d="M-40 0 L40 0 L28 22 L-28 22 Z" fill="#FF6B6B"/><path d="M0 0 L0 -60 L34 -6 Z" fill="#FFFFFF"/></g>'
              '<g transform="translate(300,660) scale(.8)"><path d="M-40 0 L40 0 L28 22 L-28 22 Z" fill="#FFD43B"/><path d="M0 0 L0 -60 L34 -6 Z" fill="#FFFFFF"/></g>')
    colina_p = '<path d="M380 800 Q520 470 900 430 Q1120 420 1200 470 V800 Z" fill="#2F6B3A"/><path d="M380 800 Q560 560 900 520 Q1100 510 1200 540 V800 Z" fill="#3D8448"/>'
    faro = ('<g transform="translate(940,430)"><path d="M-46 0 L46 0 L30 -230 L-30 -230 Z" fill="#FFFFFF"/><path d="M-41 -40 L41 -40 L37 -80 L-37 -80 Z" fill="#FF6B6B"/>'
            '<path d="M-35 -120 L35 -120 L32 -160 L-32 -160 Z" fill="#FF6B6B"/><rect x="-40" y="-282" width="80" height="54" rx="8" fill="#3A2A4A"/>'
            '<rect x="-30" y="-276" width="60" height="42" rx="6" fill="#FFE45C"/><path d="M-48 -282 L0 -322 L48 -282 Z" fill="#FF6B6B"/></g>'
            '<path d="M905 150 L0 40 L0 300 Z" fill="#FFF6B0" opacity=".18"/>')
    camino = '<path d="M560 800 Q620 640 760 560 Q860 500 920 440" stroke="#C7A86B" stroke-width="30" fill="none" stroke-linecap="round" opacity=".7"/>'
    luces = ''.join(luciernaga(500 + (k * 37) % 420, 470 + (k * 53) % 260, 6 + k % 3) for k in range(26 if colina else 14))
    frasco = ('<g transform="translate(110,-150)"><rect x="-22" y="-10" width="44" height="58" rx="14" fill="#DFF6FF" opacity=".55" stroke="#BFE3F5" stroke-width="3"/>'
              '<rect x="-18" y="-18" width="36" height="12" rx="4" fill="#C08A55"/>' + ''.join(luciernaga(-8 + k * 8, 10 + (k % 2) * 16, 4) for k in range(3)) + '</g>')
    ninos = (nino(560, 800, 1.0, 'media', 'negro', 'corto', '#FFD43B', '#3B5BDB', mano_i=(-60, -180), mano_d=(50, -120), boca='feliz', mirar=-6) +
             nino(760, 790, 1.0, 'morena', 'negro', 'cola', '#FF6FA5', '#7048E8', mano_i=(-40, -110), mano_d=(80, -150), boca='feliz', falda=True,
                  delante=frasco if not colina else ''))
    if colina:
        ninos += ''.join(luciernaga(560 + k * 30, 470 - k * 22, 5) for k in range(6))
    return svg(cielo('noche') + estrellas + mar + barcos + colina_p + faro + camino + luces + ninos)


def p_rio():
    rio = ('<path d="M0 560 Q300 520 520 600 Q760 690 1200 610 V800 H0 Z" fill="url(#agua)"/>'
           '<path d="M0 600 Q300 570 520 640" stroke="#BDEBFF" stroke-width="6" fill="none" opacity=".7"/><path d="M600 690 Q800 720 1100 660" stroke="#FFE6A8" stroke-width="8" fill="none" opacity=".8"/>')
    delfin = ('<g transform="translate(900,640) rotate(-12)"><path d="M-70 0 Q-20 -46 50 -18 Q74 -8 86 2 Q60 6 44 4 Q0 24 -70 0 Z" fill="#FF9EC0"/>'
              '<path d="M-10 -30 L6 -58 L18 -26 Z" fill="#FF8AB3"/><path d="M-70 0 L-96 -18 L-90 12 Z" fill="#FF8AB3"/><circle cx="56" cy="-10" r="4" fill="#2B1B2F"/></g>'
              '<path d="M840 640 q20 -14 40 0 q20 -14 40 0" stroke="#FFFFFF" stroke-width="4" fill="none"/>')
    mapa = '<g transform="translate(-130,-160) rotate(-12)"><ellipse cx="0" cy="0" rx="58" ry="30" fill="#5CB845"/><path d="M-40 0 Q-10 -18 10 4 T44 -4" stroke="#2C8FD6" stroke-width="5" fill="none" stroke-dasharray="8 5"/><circle cx="44" cy="-4" r="6" fill="#FF6B6B"/></g>'
    saco = '<g transform="translate(1060,600)"><path d="M-30 0 Q-36 -60 -10 -70 L14 -70 Q38 -60 30 0 Z" fill="#C9A26B"/><rect x="-14" y="-82" width="26" height="14" rx="5" fill="#A88350"/></g>'
    return svg(cielo('amanecer') + sol(600, 420, 90) + nube(200, 120, 1.0, '#FFF2E0') + nube(980, 90, .9, '#FFF2E0') +
               '<path d="M0 470 Q200 400 420 460 T860 440 T1200 430 V600 H0 Z" fill="#4FA35B"/>' + arbol(80, 520, 1.3, '#3F9A4A', '#2F7F3A') + arbol(1150, 510, 1.4, '#3F9A4A', '#2F7F3A') +
               rio + delfin + saco +
               ''.join(pajaro(300 + k * 70, 150 + (k % 2) * 30, .55, '#4B3B6B') for k in range(3)) +
               nino(320, 800, 1.1, 'morena', 'negro', 'largo', '#20C997', '#7048E8', mano_i=(-70, -150), mano_d=(60, -120), boca='feliz', falda=True, delante=mapa) +
               nino(590, 800, 1.05, 'oscura', 'negro', 'rizado', '#FF922B', '#3B5BDB', mano_i=(-50, -110), mano_d=(80, -170), boca='oh', mirar=-8))


def p_espera():
    quiosco = ('<g filter="url(#sombra)"><rect x="300" y="300" width="600" height="300" rx="16" fill="#FFE8A3"/><rect x="340" y="350" width="240" height="140" rx="10" fill="#FFFFFF"/>'
               '<rect x="620" y="350" width="240" height="210" rx="10" fill="#8FD3FF" opacity=".55"/>'
               + ''.join(f'<rect x="{360 + k * 70}" y="{372 + (k % 2) * 50}" width="50" height="38" rx="6" fill="{c}"/>' for k, c in enumerate(['#FF6B6B', '#69DB7C', '#4DABF7']))
               + '<path d="M260 300 L940 300 L900 230 L300 230 Z" fill="#FF6B6B"/>'
               + ''.join(f'<path d="M{260 + k * 85} 300 q42 40 85 0" fill="{"#FF6B6B" if k % 2 == 0 else "#FFFFFF"}"/>' for k in range(8)) + '</g>')
    paraguas = '<g transform="translate(-110,-130) rotate(-30)"><path d="M-50 0 Q0 -60 50 0 Q38 -8 25 0 Q12 -8 0 0 Q-12 -8 -25 0 Q-38 -8 -50 0 Z" fill="#9775FA"/><path d="M-20 -20 L40 -50" stroke="#5F3DC4" stroke-width="4"/><line x1="0" y1="0" x2="0" y2="70" stroke="#5F3DC4" stroke-width="5"/></g>'
    galleta = '<circle cx="62" cy="-118" r="13" fill="#E9B872"/><circle cx="58" cy="-122" r="2.5" fill="#8A5A33"/><circle cx="66" cy="-114" r="2.5" fill="#8A5A33"/>'
    return svg(cielo('lluvia') + '<g opacity=".7">' + arcoiris(1000, 470, 210) + '</g>' +
               ''.join(f'<rect x="{x}" y="{h}" width="110" height="{560 - h}" fill="{c}" opacity=".85"/>' for x, h, c in [(0, 260, '#B4BFD6'), (110, 320, '#A3AFC9'), (960, 300, '#B4BFD6'), (1080, 240, '#A3AFC9')]) +
               '<rect y="560" width="1200" height="240" fill="#8D96A8"/><rect y="560" width="1200" height="40" fill="#B9C1CF"/>' + quiosco + gotas(110, techo=(260, 940, 236)) +
               '<ellipse cx="200" cy="700" rx="90" ry="14" fill="#7BA7D6" opacity=".6"/>' +
               nino(480, 790, 1.05, 'clara', 'castano', 'largo', '#FFD43B', '#3B5BDB', mano_i=(-70, -150), mano_d=(50, -110), boca='feliz', falda=True, delante=paraguas, mirar=6) +
               nino(730, 790, 1.05, 'morena', 'negro', 'corto', '#4DABF7', '#364FC7', mano_i=(-60, -118), mano_d=(64, -120), boca='feliz', delante=galleta, mirar=-6))


def p_huella():
    casa = ('<g filter="url(#sombra)"><rect x="620" y="250" width="520" height="350" fill="#FFE3B3"/><path d="M590 260 L880 90 L1170 260 Z" fill="#E8590C"/>'
            '<rect x="820" y="400" width="110" height="200" rx="8" fill="#8B5A35"/><circle cx="910" cy="500" r="7" fill="#FFD43B"/>'
            '<rect x="680" y="330" width="100" height="90" rx="8" fill="#8FD3FF"/><rect x="980" y="330" width="100" height="90" rx="8" fill="#8FD3FF"/>'
            '<rect x="600" y="590" width="560" height="26" fill="#C9A26B"/></g>')
    huellas = ''.join(f'<g transform="translate({120 + k * 70},{720 - k * 14}) rotate({-10 + (k % 2) * 20})" fill="#7A4A2A" opacity=".75"><ellipse cx="0" cy="0" rx="10" ry="12"/><circle cx="-10" cy="-14" r="4"/><circle cx="0" cy="-18" r="4"/><circle cx="10" cy="-14" r="4"/></g>' for k in range(7))
    manta = '<path d="M820 650 Q900 610 1000 640 L1010 720 Q900 740 810 715 Z" fill="#9775FA"/><path d="M830 670 L1000 660 M826 695 L1004 690" stroke="#B197FC" stroke-width="6"/>'
    pelota = '<circle cx="990" cy="650" r="24" fill="#FF3B3B"/><path d="M972 640 Q990 630 1006 642" stroke="#FFFFFF" stroke-width="4" fill="none"/>'
    return svg(cielo() + sol(160, 120) + nube(420, 110) + colinas(600) + casa + '<ellipse cx="110" cy="740" rx="90" ry="22" fill="#5EC4F0"/>' + huellas + manta + pelota +
               perro(930, 720, 1.1, '#E8A35C', voltear=False) +
               nino(600, 800, 1.05, 'media', 'negro', 'corto', '#69DB7C', '#364FC7', mano_i=(-50, -110), mano_d=(80, -70), boca='oh', mirar=6))


def p_libreta():
    tomates = ''.join(f'<g transform="translate({x},560)"><path d="M0 0 L0 -150" stroke="#3E9A3B" stroke-width="6"/>'
                      + ''.join(f'<ellipse cx="{(-1) ** i * 22}" cy="{-40 - i * 26}" rx="22" ry="10" fill="#5CB845" transform="rotate({(-1) ** i * 25} {(-1) ** i * 22} {-40 - i * 26})"/>' for i in range(4))
                      + ''.join(f'<circle cx="{(-1) ** i * 14}" cy="{-60 - i * 34}" r="13" fill="#FF4D4D"/>' for i in range(3)) + '</g>' for x in range(660, 1180, 110))
    tierra = '<path d="M560 600 Q880 560 1200 590 V800 H560 Z" fill="#8B5A35"/>' + ''.join(f'<path d="M{580 + k * 60} {640 + (k % 3) * 40} q20 -6 40 0" stroke="#6B4423" stroke-width="5" fill="none"/>' for k in range(10))
    libreta = ('<g transform="translate(-74,-130) rotate(-8)"><rect x="-30" y="-38" width="60" height="76" rx="6" fill="#FFFFFF" stroke="#4DABF7" stroke-width="5"/>'
               + ''.join(f'<line x1="-18" y1="{-20 + i * 14}" x2="18" y2="{-20 + i * 14}" stroke="#C9C2DD" stroke-width="3"/>' for i in range(4)) + '</g>')
    regadera = ('<g transform="translate(96,-150) rotate(18)"><path d="M-20 0 L34 0 L42 40 L-28 40 Z" fill="#20C997"/><path d="M34 10 Q70 -4 88 14" stroke="#20C997" stroke-width="10" fill="none" stroke-linecap="round"/>'
                '<path d="M-24 8 Q-46 10 -40 32" stroke="#14A37F" stroke-width="7" fill="none"/></g>')
    agua = ''.join(f'<line x1="{640 + k * 14}" y1="{470 + k * 6}" x2="{650 + k * 14}" y2="{520 + k * 6}" stroke="#8FD3FF" stroke-width="5" stroke-linecap="round"/>' for k in range(5))
    return svg(cielo() + sol(1040, 130) + nube(300, 110) + colinas(520) + '<rect x="0" y="560" width="1200" height="240" fill="#7ED957"/>' + tierra + tomates +
               '<rect x="40" y="470" width="150" height="110" rx="10" fill="#4DABF7"/><rect x="50" y="480" width="130" height="16" rx="5" fill="#74C0FC"/>' + agua +
               nino(430, 800, 1.15, 'morena', 'negro', 'cola', '#FF922B', '#7048E8', mano_i=(-70, -130), mano_d=(90, -150), boca='feliz', falda=True,
                    delante=libreta + regadera, mirar=6))


def p_biblioteca():
    carrito = ('<g transform="translate(640,610)"><rect x="-90" y="-80" width="180" height="70" rx="10" fill="#9775FA"/>'
               + ''.join(libro(-50 + k * 50, -96, 40, 34, c) for k, c in enumerate(['#69DB7C', '#4DABF7', '#FFD43B']))
               + '<circle cx="-60" cy="0" r="16" fill="#3A2A4A"/><circle cx="60" cy="0" r="16" fill="#3A2A4A"/><path d="M90 -70 L130 -120" stroke="#5F3DC4" stroke-width="10" stroke-linecap="round"/></g>')
    atlas = '<g transform="translate(70,-150)"><rect x="-34" y="-28" width="68" height="56" rx="6" fill="#1C7ED6"/><circle cx="0" cy="0" r="18" fill="#74C0FC"/><path d="M-10 -8 Q0 -16 8 -6 Q14 4 2 10 Q-10 12 -10 -8 Z" fill="#69DB7C"/></g>'
    return svg(interior() + estante(60, 200, 260, 300) + estante(360, 200, 260, 300, etiqueta='#40C057') + estante(900, 200, 260, 300) +
               '<rect x="420" y="130" width="140" height="46" rx="12" fill="#FFFFFF" filter="url(#sombra)"/><rect x="438" y="146" width="104" height="8" rx="4" fill="#40C057"/><rect x="438" y="160" width="70" height="6" rx="3" fill="#C9C2DD"/>' +
               ventana(680, 120, 170, 200) + carrito +
               nino(880, 800, 1.15, 'media', 'negro', 'coletas', '#FF6FA5', '#3B5BDB', mano_i=(-60, -120), mano_d=(80, -150), boca='oh', falda=True, mirar=-6, delante=atlas))


def p_canal():
    canal = '<path d="M0 520 L1200 470 L1200 600 L0 650 Z" fill="url(#agua)"/>' + ''.join(f'<path d="M{x} {560 - x // 24} q20 -8 40 0" stroke="#BDEBFF" stroke-width="4" fill="none"/>' for x in range(30, 1200, 110))
    regla = '<rect x="980" y="380" width="26" height="200" rx="4" fill="#FFFFFF"/>' + ''.join(f'<line x1="980" y1="{390 + k * 18}" x2="{996 if k % 2 else 1006}" y2="{390 + k * 18}" stroke="#2B1B2F" stroke-width="3"/>' for k in range(10)) + '<rect x="975" y="440" width="36" height="8" fill="#FF3B3B"/>'
    pizarra = ('<g filter="url(#sombra)"><rect x="200" y="300" width="250" height="170" rx="12" fill="#2F5D50" stroke="#8B5A35" stroke-width="12"/>'
               '<rect x="240" y="470" width="14" height="140" fill="#8B5A35"/><rect x="396" y="470" width="14" height="140" fill="#8B5A35"/>'
               '<path d="M236 340 h120" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/><path d="M236 372 h170" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".8"/>'
               '<circle cx="400" cy="420" r="26" fill="none" stroke="#FFD43B" stroke-width="5"/><path d="M400 404 V420 L412 428" stroke="#FFD43B" stroke-width="4" fill="none"/></g>')
    return svg(cielo() + sol(1050, 120) + nube(600, 100) + colinas(470, '#A5E38A', '#7ED957') + canal + regla + '<rect y="640" width="1200" height="160" fill="#7ED957"/>' +
               flores(range(560, 1180, 50), 690) + pizarra +
               nino(600, 800, 1.2, 'morena', 'negro', 'corto', '#5C7CFA', '#364FC7', mano_i=(-90, -170), mano_d=(50, -110), boca='sonrisa', mirar=-8) +
               nino(800, 800, .9, 'media', 'negro', 'coletas', '#FFD43B', '#7048E8', mano_i=(-50, -110), mano_d=(50, -110), boca='oh', falda=True, mirar=-10))


def p_plaza():
    banderines = ''.join(f'<path d="M{k * 80} {90 + abs(7 - k % 15) * 4} l40 0 l-20 40 Z" fill="{c}"/>' for k, c in enumerate(['#FF6B6B', '#FFD43B', '#4DABF7', '#69DB7C', '#B197FC'] * 3))
    puesto = lambda x, c: (f'<g filter="url(#sombra)"><rect x="{x}" y="300" width="230" height="200" rx="8" fill="#FFFFFF"/>'
                           + ''.join(f'<path d="M{x - 10 + k * 50} 300 q25 34 50 0" fill="{c if k % 2 == 0 else "#FFFFFF"}"/>' for k in range(5))
                           + f'<rect x="{x - 10}" y="240" width="250" height="60" fill="{c}"/></g>')
    aros = '<g transform="translate(110,-130)"><circle r="24" fill="none" stroke="#FF922B" stroke-width="7"/></g>'
    notas = '<text x="760" y="300" font-size="54" fill="#9775FA" font-family="Segoe UI Symbol, sans-serif">♪</text><text x="820" y="260" font-size="40" fill="#FF6FA5" font-family="Segoe UI Symbol, sans-serif">♫</text>'
    return svg(cielo() + sol(1080, 110) + banderines + puesto(60, '#FF6B6B') + puesto(480, '#4DABF7') + puesto(900, '#69DB7C') +
               '<rect y="520" width="1200" height="280" fill="#EBC99A"/>' + ''.join(f'<circle cx="{140 + k * 28}" cy="{440 - (k % 2) * 14}" r="13" fill="{c}"/>' for k, c in enumerate(['#FF6B6B', '#FFD43B', '#FF922B', '#69DB7C'])) +
               '<g transform="translate(980,600)"><rect x="-10" y="-60" width="20" height="60" fill="#8B5A35"/><circle cx="0" cy="-60" r="10" fill="#FF922B"/></g>' + notas +
               nino(300, 800, 1.0, 'media', 'negro', 'corto', '#FFD43B', '#364FC7', mano_i=(-50, -110), mano_d=(110, -170), boca='feliz', delante=aros) +
               nino(600, 800, .95, 'morena', 'negro', 'coletas', '#9775FA', '#FF6FA5', mano_i=(-80, -170), mano_d=(80, -170), boca='feliz', falda=True) +
               nino(900, 800, 1.05, 'media', 'negro', 'largo', '#20C997', '#5F3DC4', mano_i=(-50, -110), mano_d=(50, -110), boca='sonrisa', falda=True,
                    ).replace(CABELLO['negro'], '#D8D8D8', 3))


def p_estanque():
    estanque = '<ellipse cx="640" cy="620" rx="440" ry="120" fill="url(#agua)"/><ellipse cx="640" cy="606" rx="400" ry="96" fill="#7FD3F7" opacity=".35"/>'
    olas = ''.join(f'<path d="M{380 + k * 90} {600 + (k % 2) * 30} q20 -16 40 0 q20 -16 40 0" stroke="#FFFFFF" stroke-width="4" fill="none" opacity=".85"/>' for k in range(6))
    barca = '<g transform="translate(760,610) rotate(-12)"><path d="M-60 0 L60 0 L42 26 L-42 26 Z" fill="#FF6B6B"/><path d="M0 0 L0 -90 L50 -10 Z" fill="#FFFFFF"/><path d="M0 -6 L0 -70 L-36 -12 Z" fill="#FFD43B"/></g>'
    viento = ''.join(f'<path d="M{80 + k * 40} {200 + k * 70} q60 -30 120 0 t120 0" stroke="#FFFFFF" stroke-width="6" fill="none" opacity=".8" stroke-linecap="round"/>' for k in range(3))
    return svg(cielo() + nube(300, 130) + nube(820, 100, 1.2) + viento + colinas(520) + arbol(1080, 520, 1.3) + arbol(140, 560, 1.1) + estanque + olas + barca +
               '<g fill="#9AA5B1">' + ''.join(f'<ellipse cx="{240 + k * 110}" cy="{720 - (k % 2) * 10}" rx="30" ry="16"/>' for k in range(8)) + '</g>' +
               nino(330, 800, 1.15, 'morena', 'negro', 'corto', '#FF922B', '#364FC7', mano_i=(-60, -120), mano_d=(110, -150), boca='oh', mirar=10))


def p_puente():
    mesa = '<rect x="160" y="520" width="880" height="40" rx="10" fill="url(#madera)"/><rect x="200" y="560" width="30" height="200" fill="#8B5A35"/><rect x="970" y="560" width="30" height="200" fill="#8B5A35"/>'
    pilas = ''.join(f'<rect x="{x}" y="{520 - (k + 1) * 26}" width="110" height="24" rx="4" fill="{c}"/>' for x in (330, 760) for k, c in enumerate(['#FF6B6B', '#4DABF7', '#FFD43B', '#69DB7C']))
    acordeon = '<path d="M440 416 ' + ' '.join(f'L{440 + k * 20} {416 + (14 if k % 2 else 0)}' for k in range(1, 17)) + '" stroke="#FFFFFF" stroke-width="12" fill="none" stroke-linejoin="round" filter="url(#sombra)"/>'
    bloques = ''.join(f'<rect x="{470 + k * 42}" y="{368 - (k % 2) * 2}" width="36" height="36" rx="6" fill="{c}"/>' for k, c in enumerate(['#FF6B6B', '#9775FA', '#20C997', '#FF922B', '#4DABF7', '#FFD43B', '#FF6FA5']))
    pizarra = '<rect x="760" y="80" width="300" height="170" rx="12" fill="#2F5D50" stroke="#8B5A35" stroke-width="10"/><text x="790" y="180" font-size="64" fill="#FFFFFF" font-family="Segoe UI, sans-serif" font-weight="700">7 ★</text>'
    chispas = ''.join(f'<path d="M{x} {y} l6 14 l14 6 l-14 6 l-6 14 l-6 -14 l-14 -6 l14 -6 Z" fill="#FFD43B"/>' for x, y in [(560, 300), (700, 280), (620, 250)])
    return svg(interior() + ventana(120, 90, 220, 220) + pizarra + mesa + pilas + acordeon + bloques + chispas +
               nino(220, 800, 1.0, 'clara', 'castano', 'cola', '#FF6FA5', '#7048E8', mano_i=(-50, -110), mano_d=(96, -250), boca='feliz', falda=True) +
               nino(1000, 800, 1.0, 'morena', 'negro', 'corto', '#4DABF7', '#364FC7', mano_i=(-96, -250), mano_d=(50, -110), boca='feliz'))


def p_cajas():
    caja = lambda x, color, et: (f'<g transform="translate({x},640)" filter="url(#sombra)"><path d="M-110 0 L110 0 L100 -150 L-100 -150 Z" fill="#D9A066"/>'
                                 f'<path d="M-100 -150 L-130 -190 L-10 -170 L0 -150 Z" fill="#E8B57E"/><path d="M100 -150 L130 -190 L10 -170 L0 -150 Z" fill="#C98F55"/>'
                                 f'<rect x="-50" y="-100" width="100" height="44" rx="8" fill="{color}"/><text x="0" y="-70" text-anchor="middle" font-size="26" font-family="Segoe UI Emoji">{et}</text></g>')
    ballena = '<g transform="translate(90,-150)"><rect x="-36" y="-30" width="72" height="60" rx="8" fill="#1C7ED6"/><path d="M-20 4 Q-4 -16 16 -2 Q26 4 22 12 Q0 20 -20 4 Z" fill="#A5D8FF"/><path d="M22 4 L32 -8 L32 12 Z" fill="#A5D8FF"/></g>'
    return svg(interior() + estante(80, 180, 260, 300) + ventana(860, 110, 220, 220) + caja(560, '#40C057', '🐾') + caja(900, '#FFD43B', '✈️') +
               ''.join(libro(500 + k * 46, 470 - k * 4, 34, 46, c, rot=-6 + k * 4) for k, c in enumerate(['#FF922B', '#4DABF7', '#B197FC'])) +
               nino(320, 800, 1.1, 'oscura', 'negro', 'rizado', '#69DB7C', '#364FC7', mano_i=(-50, -110), mano_d=(96, -150), boca='feliz', delante=ballena, mirar=6))


def p_sendero():
    lago = '<ellipse cx="900" cy="440" rx="280" ry="60" fill="url(#agua)"/>'
    montes = '<path d="M0 470 L200 250 L380 470 Z" fill="#9F8FEA"/><path d="M260 470 L520 200 L760 470 Z" fill="#8C7BE0"/><path d="M640 470 L880 260 L1120 470 Z" fill="#A99BF0"/>'
    camino = '<path d="M520 800 Q560 650 700 560 Q820 490 880 450" stroke="#E9C88E" stroke-width="70" fill="none" stroke-linecap="round"/>'
    cerrado = '<g transform="translate(160,560)"><rect x="-6" y="0" width="12" height="120" fill="#8B5A35"/><rect x="-80" y="-60" width="160" height="70" rx="10" fill="#FF6B6B"/><path d="M-50 -40 L50 -10 M50 -40 L-50 -10" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/></g>'
    flecha = '<g transform="translate(880,560)"><rect x="-6" y="0" width="12" height="100" fill="#8B5A35"/><path d="M-80 -50 L50 -50 L80 -25 L50 0 L-80 0 Z" fill="#FFD43B"/><path d="M-50 -25 h80" stroke="#8B5A35" stroke-width="6"/></g>'
    mapa = '<g transform="translate(96,-170) rotate(10)"><rect x="-40" y="-30" width="80" height="60" rx="5" fill="#FFF3BF"/><path d="M-26 14 Q-6 -16 10 6 T30 -14" stroke="#FF6B6B" stroke-width="4" fill="none" stroke-dasharray="6 4"/><circle cx="30" cy="-14" r="5" fill="#4DABF7"/></g>'
    mochila = '<rect x="22" y="-170" width="40" height="70" rx="14" fill="#FF922B"/>'
    return svg(cielo() + sol(1060, 110) + nube(380, 110) + montes + lago + colinas(520, '#8FD86D', '#6CC453') + camino +
               arbol(80, 560, 1.2) + arbol(330, 600, .9) + arbol(1120, 600, 1.3) + arbol(990, 640, .9) + cerrado + flecha + flores(range(30, 520, 60), 720) +
               nino(560, 800, 1.1, 'media', 'negro', 'cola', '#20C997', '#5F3DC4', mano_i=(-50, -110), mano_d=(96, -160), boca='sonrisa', falda=False, detras=mochila, delante=mapa, mirar=8))


def p_semillas():
    macetas = lambda x, brote, c: (f'<g transform="translate({x},520)"><path d="M-40 0 L40 0 L30 60 L-30 60 Z" fill="{c}"/><rect x="-46" y="-12" width="92" height="16" rx="5" fill="{c}"/>'
                                   + (f'<path d="M0 -10 V-80" stroke="#3E9A3B" stroke-width="6"/><circle cx="0" cy="-96" r="24" fill="#FFD43B"/><circle cx="0" cy="-96" r="11" fill="#8B5A35"/>'
                                      f'<ellipse cx="-16" cy="-46" rx="16" ry="8" fill="#5CB845"/>' if brote else '<path d="M0 -10 V-34" stroke="#3E9A3B" stroke-width="5"/><ellipse cx="-8" cy="-36" rx="10" ry="5" fill="#5CB845"/><ellipse cx="8" cy="-36" rx="10" ry="5" fill="#5CB845"/>') + '</g>')
    luz = '<path d="M760 120 L1000 120 L1200 560 L560 560 Z" fill="#FFF3BF" opacity=".45"/>'
    libreta = '<g transform="translate(-100,-140) rotate(-10)"><rect x="-26" y="-34" width="52" height="68" rx="5" fill="#FFFFFF" stroke="#FF6B6B" stroke-width="4"/>' + ''.join(f'<line x1="-14" y1="{-18 + i * 12}" x2="14" y2="{-18 + i * 12}" stroke="#C9C2DD" stroke-width="3"/>' for i in range(4)) + '</g>'
    return svg(interior() + luz + ventana(780, 110, 240, 230) + '<rect x="560" y="560" width="600" height="20" fill="#C99A68"/>' +
               macetas(680, True, '#E8590C') + macetas(800, True, '#E8590C') + macetas(920, True, '#E8590C') + macetas(1040, False, '#C2410C') +
               '<rect x="60" y="230" width="190" height="130" rx="10" fill="#FFFFFF" filter="url(#sombra)"/><rect x="80" y="252" width="150" height="20" rx="5" fill="#4DABF7"/><rect x="80" y="292" width="150" height="20" rx="5" fill="#FF6B6B"/>' +
               nino(380, 800, 1.1, 'morena', 'negro', 'coletas', '#B197FC', '#364FC7', mano_i=(-50, -110), mano_d=(100, -150), boca='feliz', falda=True, delante=libreta.replace('translate(-100,-140)', 'translate(110,-150)'), mirar=8))


def p_banca():
    banca = ('<g transform="translate(600,620)" filter="url(#sombra)"><rect x="-220" y="-110" width="440" height="30" rx="8" fill="#74C0FC"/><rect x="-220" y="-70" width="440" height="30" rx="8" fill="#A5D8FF"/>'
             '<rect x="-230" y="-30" width="460" height="30" rx="8" fill="#8B5A35"/><rect x="-200" y="0" width="24" height="70" fill="#6B4423"/><rect x="176" y="0" width="24" height="70" fill="#6B4423"/></g>')
    lata = '<g transform="translate(860,700)"><rect x="-30" y="-50" width="60" height="60" rx="8" fill="#ADB5BD"/><ellipse cx="0" cy="-50" rx="30" ry="9" fill="#74C0FC"/><path d="M-30 -40 Q0 -80 30 -40" stroke="#495057" stroke-width="4" fill="none"/></g>'
    brocha = '<g transform="translate(110,-160) rotate(30)"><rect x="-6" y="0" width="12" height="44" rx="4" fill="#8B5A35"/><rect x="-14" y="-24" width="28" height="26" rx="4" fill="#74C0FC"/></g>'
    lija = '<rect x="-110" y="-150" width="40" height="28" rx="4" fill="#E9C46A" transform="rotate(-15)"/>'
    return svg(cielo() + sol(160, 120) + nube(600, 100) + '<rect y="0" width="1200" height="420" fill="url(#dia)"/>' +
               '<rect y="380" width="1200" height="40" fill="#FFFFFF"/>' + ''.join(f'<rect x="{x}" y="330" width="14" height="90" fill="#FFFFFF"/>' for x in range(0, 1200, 60)) +
               arbol(160, 470, 1.3) + arbol(1060, 460, 1.4) + '<rect y="470" width="1200" height="330" fill="#D9CBB4"/>' + banca + lata +
               nino(250, 800, 1.05, 'media', 'negro', 'largo', '#FFD43B', '#5F3DC4', mano_i=(-70, -110), mano_d=(110, -170), boca='feliz', falda=True, delante=brocha) +
               nino(990, 800, 1.0, 'morena', 'negro', 'corto', '#FF6B6B', '#364FC7', mano_i=(-90, -150), mano_d=(50, -110), boca='sonrisa', delante=lija.replace('-110', '-120')))


def p_brujula():
    mesa = '<rect x="240" y="500" width="720" height="40" rx="10" fill="url(#madera)"/><rect x="280" y="540" width="30" height="220" fill="#8B5A35"/><rect x="890" y="540" width="30" height="220" fill="#8B5A35"/>'
    mapas = '<g transform="rotate(-4 600 470)"><rect x="300" y="440" width="300" height="64" rx="6" fill="#FFF3BF"/><path d="M320 480 Q380 450 430 480 T560 470" stroke="#4DABF7" stroke-width="5" fill="none"/></g><rect x="620" y="446" width="240" height="58" rx="6" fill="#E7F5FF"/><path d="M650 480 l40 -18 l40 18 l40 -14" stroke="#40C057" stroke-width="5" fill="none"/>'
    flecha = '<g filter="url(#sombra)"><rect x="80" y="150" width="300" height="90" rx="16" fill="#FFFFFF"/><path d="M120 195 H300 M270 165 L320 195 L270 225" stroke="#1C7ED6" stroke-width="16" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'
    brujula = ('<g transform="translate(110,-170)"><circle r="34" fill="#E9B872" stroke="#B07D3A" stroke-width="6"/><circle r="24" fill="#FFF9E6"/>'
               '<path d="M0 -20 L6 0 L0 20 L-6 0 Z" fill="#FF3B3B"/><path d="M0 0 L6 0 L0 20 L-6 0 Z" fill="#495057"/><circle r="3" fill="#2B1B2F"/><text x="-5" y="-26" font-size="12" font-family="Segoe UI" font-weight="700" fill="#B07D3A">N</text></g>')
    return svg(interior('url(#muro)') + estante(880, 160, 260, 300) + flecha + '<rect x="440" y="100" width="300" height="200" rx="14" fill="#2F5D50" opacity=".9"/>'
               '<circle cx="590" cy="200" r="70" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="6 8"/><path d="M590 130 V270 M520 200 H660" stroke="#FFFFFF" stroke-width="3"/>' +
               mesa + mapas +
               nino(400, 800, 1.1, 'media', 'negro', 'corto', '#9775FA', '#364FC7', mano_i=(-50, -110), mano_d=(100, -150), boca='oh', delante=brujula, mirar=6) +
               nino(820, 800, 1.2, 'clara', 'castano', 'largo', '#20C997', '#495057', mano_i=(-90, -170), mano_d=(50, -110), boca='sonrisa', falda=True, mirar=-6))


def p_pagina():
    poste = '<rect x="880" y="200" width="22" height="440" fill="#8B5A35"/><rect x="820" y="210" width="140" height="14" fill="#8B5A35"/>'
    nido = '<g transform="translate(890,190)"><ellipse cx="0" cy="0" rx="62" ry="46" fill="#B9733A"/><path d="M-62 0 Q0 -60 62 0" fill="#C9864B"/><ellipse cx="-14" cy="6" rx="18" ry="20" fill="#5C3417"/></g>'
    libro_ab = ('<g transform="translate(150,-150) rotate(-6)"><path d="M0 0 Q-40 -12 -80 0 L-80 60 Q-40 48 0 60 Z" fill="#FFFFFF" stroke="#1C7ED6" stroke-width="5"/>'
                '<path d="M0 0 Q40 -12 80 0 L80 60 Q40 48 0 60 Z" fill="#FFFFFF" stroke="#1C7ED6" stroke-width="5"/>'
                '<ellipse cx="-40" cy="30" rx="22" ry="16" fill="#C9864B"/><path d="M20 14 h40 M20 28 h40 M20 42 h30" stroke="#C9C2DD" stroke-width="4"/>'
                '<path d="M-4 -6 L-4 90 L4 80 L12 90 L12 -6 Z" fill="#4DABF7"/></g>')
    return svg(cielo() + sol(160, 120) + nube(520, 110) + colinas(560) + arbol(1120, 580, 1.2) + poste + nido + pajaro(980, 170, 1.4, voltear=True) +
               flores(range(40, 800, 60), 720) +
               nino(420, 800, 1.15, 'morena', 'negro', 'coletas', '#FFD43B', '#7048E8', mano_i=(-50, -110), mano_d=(120, -180), boca='feliz', falda=True, delante=libro_ab, mirar=-10))


def p_taller():
    arbol_grande = '<g><rect x="900" y="300" width="60" height="500" fill="#8B5A35"/><circle cx="930" cy="230" r="170" fill="#3E9A3B"/><circle cx="820" cy="280" r="110" fill="#4FB34A"/><circle cx="1060" cy="280" r="120" fill="#4FB34A"/>'
    papel = '<g transform="translate(860,250) rotate(-14)"><rect x="-50" y="-36" width="100" height="72" rx="4" fill="#FFFFFF"/><rect x="-30" y="-10" width="60" height="22" rx="4" fill="none" stroke="#1C7ED6" stroke-width="4"/>' + ''.join(f'<circle cx="{-22 + k * 15}" cy="20" r="6" fill="#1C7ED6"/>' for k in range(4)) + '</g></g>'
    escoba = '<g transform="translate(120,-170) rotate(-28)"><rect x="-5" y="-260" width="10" height="300" rx="4" fill="#C08A55"/><path d="M-26 -300 L26 -300 L18 -258 L-18 -258 Z" fill="#E9C46A"/></g>'
    hojas = ''.join(f'<rect x="{x}" y="{y}" width="60" height="44" rx="4" fill="#FFFFFF" transform="rotate({r} {x} {y})" filter="url(#sombra)"/>' for x, y, r in [(140, 650, -12), (240, 700, 18), (300, 640, 6)])
    return svg(cielo() + sol(1100, 90, 60) + nube(400, 110) + colinas(560) + arbol_grande + papel +
               '<g filter="url(#sombra)"><rect x="40" y="160" width="340" height="330" rx="10" fill="#FFF3DC"/><rect x="70" y="190" width="280" height="260" rx="6" fill="url(#dia)"/>'
               '<path d="M70 190 Q150 300 110 450 L70 450 Z" fill="#FF8787"/><rect x="40" y="480" width="340" height="18" fill="#E2B985"/></g>' + hojas +
               nino(560, 800, 1.15, 'media', 'negro', 'corto', '#FF922B', '#364FC7', mano_i=(-40, -150), mano_d=(110, -190), boca='pensando', delante=escoba, mirar=-10))


PORTADAS = {
    'La semilla que quería conocer el bosque': p_semilla,
    'El faro de las luciérnagas': lambda: p_faro(False),
    'El faro de las luciérnagas: la colina iluminada': lambda: p_faro(True),
    'El mapa del río brillante': p_rio,
    'La espera bajo el techo': p_espera,
    'La huella junto al porche': p_huella,
    'La libreta del huerto': p_libreta,
    'El aviso de la biblioteca': p_biblioteca,
    'El aviso del canal': p_canal,
    'El cartel de la plaza': p_plaza,
    'El estanque sereno': p_estanque,
    'El puente de papel': p_puente,
    'El registro de las cajas': p_cajas,
    'El sendero del mapa': p_sendero,
    'El turno de las semillas': p_semillas,
    'La banca del patio': p_banca,
    'La brújula de la biblioteca': p_brujula,
    'La página marcada': p_pagina,
    'Los papeles del taller': p_taller,
}


def slug(t):
    import unicodedata
    t = unicodedata.normalize('NFD', t.lower())
    t = ''.join(c for c in t if unicodedata.category(c) != 'Mn')
    return ''.join(c if c.isalnum() else '-' for c in t).strip('-').replace('--', '-')


if __name__ == '__main__':
    salida = sys.argv[1]
    os.makedirs(salida, exist_ok=True)
    for titulo, fn in PORTADAS.items():
        with open(os.path.join(salida, slug(titulo) + '.svg'), 'w', encoding='utf-8') as f:
            f.write(fn())
    print(len(PORTADAS), 'portadas')
