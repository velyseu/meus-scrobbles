"""Ano e cores de cada disco, para o app desenhar o vinil ou o CD.

As capas não são baixadas nem imitadas. `dados/discos.json` guarda à mão o ano e três cores
que lembram a capa: [artista, disco, ano, "base faixa filete"]. Sem cores anotadas, o selo fica branco.
"""
import re
from collections import Counter, defaultdict
from functools import lru_cache

from curadoria import chave, formas, letras

# Só o que é informação de edição; "(1974)", "(Vol 1)" e "(Blue Album)" fazem parte do nome.
EDICAO = re.compile(r"\s*[(\[][^)\]]*(remaster|deluxe|mix|edition|edição|version|versão|expanded|anniversary|mono|stereo|b[oô]nus|standard|archive)[^)\]]*[)\]]+"
                    r"|\s*[-–:]\s*[^-–:]*(remaster|deluxe|edition|anniversary)[^-–:]*$|\s+\d+th anniversary.*$", re.I)
SO_ANO = re.compile(r"\((19\d\d|20\d\d)\)\s*$")


def limpo(disco):
    d = EDICAO.sub("", disco).strip()
    return (d[1:-1] if len(d) > 2 and d[0] in '"“' and d[-1] in '"”' else d) or disco


@lru_cache(None)
def identidade(artista, disco):
    """Junta as edições do mesmo disco. O que mais houver entre parênteses separa: (1974), (Vol. 1), (Teal Album)."""
    return chave(artista), letras(limpo(disco)) or letras(disco)


class Fichas:
    def __init__(self, anotados=(), listas=(), mapa=None):
        self.cores, self.anos, self.por_forma = {}, {}, defaultdict(dict)
        for artista, disco, ano, cores in anotados:
            self.anos[identidade(artista, disco)] = ano
            if cores:
                self.cores[identidade(artista, disco)] = cores.split()
        for l in listas:
            for _, artista, disco, ano in l["itens"]:
                for f in formas(disco, artista, ano) if ano else ():
                    self.por_forma[chave(artista)].setdefault(f, ano)
        self.decada = {chave(a): d for a, d in (mapa or {}).items() if d}

    def ano(self, artista, disco):
        i = identidade(artista, disco)
        if i in self.anos:
            return self.anos[i]
        no_nome = SO_ANO.search(disco)
        if no_nome:
            return int(no_nome[1])
        f = self.por_forma.get(i[0], {})
        achado = [f[x] for x in formas(disco, artista) if x in f]
        return min(achado) if achado else 0

    def ficha(self, artista, disco):
        """[ano ou 0, 1 se for CD, cores ou 0]. Sem o ano do disco, vale a década do artista."""
        ano = self.ano(artista, disco)
        return [ano, int((ano or self.decada.get(chave(artista), 0)) >= 1990), self.cores.get(identidade(artista, disco), 0)]


def estante(ss, fichas, quantos=60):
    """Os discos mais ouvidos: [artista, disco, execuções, ano, cd, cores]."""
    n, nomes = Counter(), defaultdict(Counter)
    for s in ss:
        if s.al:
            i = identidade(s.da, s.al)
            n[i] += 1
            nomes[i][s.da, limpo(s.al)] += 1
    out = []
    for i, k in sorted(n.items(), key=lambda x: (-x[1], x[0]))[:quantos]:
        (a, al), _ = min(nomes[i].items(), key=lambda x: (-x[1], x[0]))
        out.append([a, al, k, *fichas.ficha(a, al)])
    return out


def diario(ss, fichas):
    """O que tocou em cada dia, para o app contar qualquer período. As tabelas já vêm na ordem dos
    desempates dos rankings, então quem empata aparece aqui e lá na mesma posição.
    dias: [dias desde o início, linha de faixas, linha de faixas…]; faixas: [nome, artista, disco ou -1];
    discos: [nome, artista, ano, cd, cores]."""
    nomes = defaultdict(Counter)
    for s in ss:
        if s.al:
            nomes[identidade(s.da, s.al)][s.da, limpo(s.al)] += 1
    artistas = {a: i for i, a in enumerate(sorted({s.a for s in ss}, key=str))}
    discos, lugar = [], {}
    for i in sorted(nomes):
        (a, al), _ = min(nomes[i].items(), key=lambda x: (-x[1], x[0]))
        lugar[i] = len(discos)
        discos.append([al, artistas[a], *fichas.ficha(a, al)])
    linha = lambda s: (s.a, s.t, lugar[identidade(s.da, s.al)] if s.al else -1)
    faixas = {x: i for i, x in enumerate(sorted({linha(s) for s in ss}, key=lambda x: (str(x[:2]), x[2])))}
    inicio, dias = ss[0].dia, defaultdict(list)
    for s in ss:
        dias[(s.dia - inicio).days].append(faixas[linha(s)])
    return {"inicio": inicio.isoformat(), "artistas": list(artistas), "discos": discos,
            "faixas": [[t, artistas[a], d] for a, t, d in faixas], "dias": [[d, *x] for d, x in sorted(dias.items())]}


def disco_da_semana(xs, artista, fichas):
    """O disco mais tocado do artista da semana: [disco, ano, cd, cores]."""
    n = Counter((limpo(s.al), s.da) for s in xs if s.a == artista and s.al)
    if not n:
        return 0
    al, dono = min(n, key=lambda x: (-n[x], x))
    return [al, *fichas.ficha(dono, al)]
