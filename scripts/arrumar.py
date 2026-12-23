"""Conserta, só na hora das contas, o que o Last.fm registrou torto. O CSV fica como veio.

1. Execuções dobradas: em 2023 e no começo de 2024 dois programas marcavam a mesma faixa, um no
   começo dela e outro no fim, no segundo em que a faixa seguinte começava.
2. Um artista escrito de dois jeitos conta como um só, com a grafia mais frequente.
3. Discos homônimos, que o Spotify não distingue, ganham o ano pela faixa que tocou.
4. Edições do mesmo disco e da mesma gravação contam juntas: "Starless - 2009 Remaster" é "Starless".
5. O Spotify credita algumas faixas de uma banda a quem tocava nela, e divide um disco de dois artistas em
   dois. A faixa volta para a banda, e o disco volta a ser um só, sem que cada um perca as suas faixas.
"""
import json
import re
import unicodedata
from collections import Counter, defaultdict
from functools import lru_cache

from comum import FONTES, ler_scrobbles
from discos import identidade, limpo

ETIQUETA = re.compile(r"\s*(?:[(\[]([^()\[\]]+)[)\]]|\s[-–]\s+((?:(?!\s[-–]\s).)+))\s*$")  # o último "(…)", "[…]" ou "- …" do nome
MESMA_GRAVACAO = re.compile(r"remaster|\bmono\b|stereo mix|\b(single|album|history|sessions?|full length) (version|edition)\b|\brecording\b|bonus track|"
                            r"^(\d{4} |new |stereo |alternate |steven wilson )*(re)?mix(ed)?\b|^\d{4} master|^including |^from [\"“]|^deluxe", re.I)
OUTRA_GRAVACAO = re.compile(r"^(?!including ).*\b(live|ao vivo|demo|early|1st|take|extended|dance|radio|original guitar)\b", re.I)
ANO_DA_REEDICAO = re.compile(r"\((\d{4}) Remasterizado\)$")  # "Roberto Carlos (1966 Remasterizado)": o ano é o do disco
MESMO_ARTISTA = {"Hall & Oates": "Daryl Hall & John Oates", "Chico Science": "Chico Science & Nação Zumbi"}
DA_BANDA = {("Andrew Latimer", "Breathless"): "Camel", ("Richard Sinclair", "Breathless"): "Camel", ("Richard Sinclair", "In the Land of Grey and Pink"): "Caravan",
            ("Noel Redding", "Axis: Bold as Love"): "Jimi Hendrix", ("Wagner Tiso", "Matança Do Porco"): "Som Imaginário", ("Wings", "Band on the Run"): "Paul McCartney"}
DONOS = {("Marieta Severo", "Chico Buarque"): "Chico Buarque"}  # os que a função abaixo não percebe: "O Meu Amor" quase sempre tocou sozinha
HOMONIMOS = {
    ("Rita Lee", "Rita Lee"): {
        1979: ["Doce Vampiro", "Mania de você", "Chega Mais", "Arrombou a Festa Número 2", "Papai Me Empresta O Carro", "Corre-corre", "Elvira Paga", "Maria Mole"],
        1980: ["Lança Perfume", "Bem-me-Quer", "Baila Comigo", "Shangrilá", "Caso Sério", "Nem Luxo Nem Lixo", "João Ninguém", "Orra Meu"],
        1993: ["Todas As Mulheres Do Mundo"]},
    ("Elis Regina", "Elis"): {
        1966: ["Carinhoso"],
        1972: ["20 Anos Blue", "Bala Com Bala", "Nada Será Como Antes", "Mucuripe", "Olhos Abertos", "Vida De Bailarina", "Águas De Março", "Atrás Da Porta", "Cais", "Me Deixa Em Paz", "Casa No Campo", "Boa Noite, Amor"],
        1973: ["Oriente", "O Caçador De Esmeralda", "Doente, Morena", "Agnus Sei", "Meio De Campo", "Cabaré", "Ladeira Da Preguiça", "Folhas Secas", "Comadre", "é com esse que eu vou"],
        1974: ["Na Batucada Da Vida", "Travessia", "Conversando No Bar", "Ponta De Areia", "O Mestre Sala Dos Mares", "Amor Até O Fim", "Dois Pra Lá, Dois Pra Cá", "Maria Rosa", "Caça À Raposa", "O Compositor Me Disse"],
        1977: ["Caxangá", "Cartomante", "Vecchio Novo", "Colagem", "Morro Velho", "Qualquer Dia", "Romaria", "A Dama Do Apocalipse", "Transversal Do Tempo", "Sentimental Eu Fico"]},
    ("Adoniran Barbosa", "Adoniran Barbosa"): {
        1974: ["Prova de Carinho", "Trem das Onze", "Saudosa Maloca", "Abrigo De Vagabundo", "Iracema", "Já Fui uma Brasa", "As Mariposa", "Deus Te Abençõe", "Bom Dia Tristeza", "Acende o Candieiro", "Apaga o Fogo Mané", "Véspera de Natal"],
        1975: ["Tocar Na Banda", "No Morro da Casa Verde", "Samba do Arnesto", "Vide Verso Meu Endereço", "Não Quero Entrar", "Malvina", "Pafunça", "Joga a Chave", "Mulher, Patrão e Cachaça", "Conselho de Mulher", "Triste Margarida", "Samba Italiano"]},
    ("Duran Duran", "Duran Duran"): {
        1981: ["Girls on Film", "Planet Earth", "Anyone Out There", "To the Shore", "Careless Memories", "Night Boat", "Sound of Thunder", "Friends of Mine", "Tel Aviv"],
        1993: ["Ordinary World", "Come Undone", "Too Much Information", "Love Voodoo", "Breath After Breath", "UMF", "None of the Above", "Shelter", "To Whom It May Concern", "Sin of the City"]},
    ("Weezer", "Weezer"): {
        1994: ["My Name Is Jonas", "No One Else", "The World Has Turned and Left Me Here", "Buddy Holly", "Undone - The Sweater Song", "Surf Wax America", "Say It Ain't So", "In the Garage", "Holiday", "Only in Dreams"],
        2001: ["Don't Let Go", "Photograph", "Hash Pipe", "Island in the Sun", "Crab", "Knock-Down Drag-Out", "Smile", "Simple Pages", "Glorious Day", "O Girlfriend"]},
}
PERTO, LONGE = 5, 30 * 60  # segundos


def nu(s):
    """Sem acento, caixa nem pontuação, e com "&" igual a "and" e "e"."""
    t = unicodedata.normalize("NFKD", s.replace("ı", "i").casefold())
    for e in (" & ", " and ", " e "):
        t = t.replace(e, " ")
    return "".join(c for c in t if c.isalnum()) or s


def sem_dobras(linhas, ate=None):
    """Tira a segunda marca da mesma execução: igual a uma das quatro anteriores e colada nela, ou
    colada no começo de outra faixa. `ate` limita a regra ao que veio do Last.fm."""
    fora = set()
    for i, (u, a, _, t) in enumerate(linhas):
        if i in fora or (ate and u > ate):
            continue
        for j in range(i + 1, min(i + 5, len(linhas))):
            v, b, _, s = linhas[j]
            if v - u > LONGE:
                break
            if (a, t) == (b, s):
                vizinhas = [linhas[k] for k in (j - 1, j + 1) if k < len(linhas)]
                if v - u <= PERTO or any(abs(x[0] - v) <= PERTO and (x[1], x[3]) != (b, s) for x in vizinhas):
                    fora.add(j)
                break
    return [x for i, x in enumerate(linhas) if i not in fora]


def da_banda(linhas):
    certo = {identidade(a, al): banda for (a, al), banda in DA_BANDA.items()}
    return [(u, certo.get(identidade(a, al), a) if al else a, al, t) for u, a, al, t in linhas]


def uma_grafia(linhas):
    jeitos = defaultdict(Counter)
    for _, a, _, _ in linhas:
        jeitos[nu(MESMO_ARTISTA.get(a, a))][MESMO_ARTISTA.get(a, a)] += 1
    certo = {k: min(c, key=lambda a: ("ı" in a, -c[a], a)) for k, c in jeitos.items()}
    return [(u, certo[nu(MESMO_ARTISTA.get(a, a))], al, t) for u, a, al, t in linhas]


def separar_homonimos(linhas, tabela=None):
    ano = {(a, al, nu(t)): y for (a, al), anos in (tabela or HOMONIMOS).items() for y, ts in anos.items() for t in ts}
    com = {a for a, _, _ in ano}
    out = []
    for u, a, al, t in linhas:
        al = ANO_DA_REEDICAO.sub(r"(\1)", al)
        if a in com:
            k = a, limpo(al), nu(sem_etiqueta(t))
            al = f"{k[1]} ({ano[k]})" if k in ano else al
        out.append((u, a, al, t))
    return out


@lru_cache(None)
def sem_etiqueta(faixa):
    """O nome da faixa sem a edição. O que diz que a gravação é outra (ao vivo, demo, o remix de alguém) fica."""
    faixa = re.sub(r"\s*[(\[]bonus track[)\]]", "", faixa, flags=re.I)
    while (m := ETIQUETA.search(faixa)) and m.start() and MESMA_GRAVACAO.search(m[1] or m[2]) and not OUTRA_GRAVACAO.search(m[1] or m[2]):
        faixa = faixa[:m.start()]
    return faixa


def donos(linhas):
    """De quem é cada disco dividido entre artistas: {(disco, artista): dono}. O dono é quem mais tocou nele.
    Uma ou duas faixas de outro artista no meio do disco de alguém são do mesmo disco. Só estar ao lado não
    basta: dá para ouvir o "Substance" do Joy Division e, em seguida, o do New Order."""
    nome = lambda al: identidade("", al)[1]
    vezes = Counter((nome(al), a) for _, a, al, _ in linhas if al)
    acima = {}

    def dono(x):
        while x in acima:
            x = acima[x]
        return x

    def junta(k, a, b):
        x, y = sorted((dono((k, a)), dono((k, b))), key=lambda q: (-vezes[q], q))
        if x != y:
            acima[y] = x

    for i, (_, a, al, _) in enumerate(linhas):
        meio = []
        for (antes, *_), (u, b, outro, _) in zip(linhas[i:i + 3], linhas[i + 1:i + 4]) if al else ():
            if u - antes > LONGE or not outro or nome(outro) != nome(al):
                break
            if b == a:
                for c in meio:
                    junta(nome(al), a, c)
                break
            meio.append(b)
    return {x: dono(x)[1] for x in acima} | {(nome(al), a): b for (a, al), b in DONOS.items()}


def uma_edicao(linhas):
    """Cada disco e cada faixa ficam com um nome só, o que mais tocou. No fim da linha vão a edição que tocou
    e o dono do disco."""
    qual = {t: nu(sem_etiqueta(t)) for *_, t in linhas}
    de, discos, faixas = donos(linhas), defaultdict(Counter), defaultdict(Counter)
    dono = lambda a, al: de.get((identidade("", al)[1], a), a)
    for _, a, al, t in linhas:
        discos[identidade(dono(a, al), al)][limpo(al)] += 1
        faixas[a, qual[t]][sem_etiqueta(t)] += 1
    certo = lambda jeitos: {k: min(c, key=lambda x: (-c[x], x)) for k, c in jeitos.items()}
    discos, faixas = certo(discos), certo(faixas)
    return [(u, a, al and discos[identidade(dono(a, al), al)], faixas[a, qual[t]], al, dono(a, al)) for u, a, al, t in linhas]


def arrumar(linhas, ate=None):
    return uma_edicao(separar_homonimos(uma_grafia(da_banda(sem_dobras(sorted(linhas), ate)))))


def historico():
    """O histórico pronto para as contas, e quantas execuções dobradas ficaram de fora."""
    linhas = ler_scrobbles()
    ate = json.loads(FONTES.read_text()).get("lastfm_ate") if FONTES.exists() else None
    prontas = arrumar(linhas, ate)
    return prontas, len(linhas) - len(prontas)
