"""GroTeck | GroNetz | Paarprobe | lokale Übergabe | Rückweg"""
import asyncio
import itertools
from pathlib import Path
from probe import gro, kern, schritt, spec

pfad = Path(spec.origin).resolve().parent
kern.laufe(gro.lese((pfad / "GroDenKiModulwahl08.gro").read_text(encoding="utf8")))


def ruf(name, *werte):
    return kern.rufe(name, list(werte), 1)


def fordere(bedingung, fall):
    if not bedingung:
        raise AssertionError(fall)


def tor(flags):
    if len(flags) != 5 or any(type(x) is not bool for x in flags):
        return "UNGUELTIG"
    return ruf("durchlass", *flags)


def pruefe(nr, a, b, antwort):
    if len(antwort) != 3 or any(type(x) is not int for x in antwort):
        return "UNGUELTIG"
    ref, c, z = antwort
    if not (1 <= c <= 9 and 1 <= z <= 9):
        return "UNGUELTIG"
    return ruf("pruefe", nr, ref, a, b, c, z)


frei = (True,) * 5


async def dienst(reader, writer):
    try:
        kopf = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 2)
        methode, ziel, version = kopf.split(b"\r\n")[0].split()
        if methode != b"GET" or version != b"HTTP/1.1":
            return
        nr, a, b = map(int, ziel.removeprefix(b"/").split(b"/"))
        if not (1 <= nr <= 81 and 1 <= a <= 9 and 1 <= b <= 9):
            return
        if schritt(not writer.is_closing(), False, True) != "SENDEN":
            return
        z = ruf("vorwert", a, b)
        writer.write(f"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{nr} {b} {z}".encode())
        await asyncio.wait_for(writer.drain(), 2)
    except (ValueError, asyncio.IncompleteReadError, asyncio.LimitOverrunError,
            asyncio.TimeoutError, ConnectionError):
        return
    finally:
        writer.close()
        await writer.wait_closed()


async def sende(adresse, flags, nr, a, b):
    entscheidung = tor(flags)
    if entscheidung != "WEITER":
        return entscheidung
    reader, writer = await asyncio.open_connection(*adresse)
    try:
        writer.write(f"GET /{nr}/{a}/{b} HTTP/1.1\r\nHost: localhost\r\n\r\n".encode())
        await writer.drain()
        kopf, daten = (await reader.read()).split(b"\r\n\r\n", 1)
        fordere(kopf.startswith(b"HTTP/1.1 200 "), kopf)
        return tuple(map(int, daten.split()))
    finally:
        writer.close()
        await writer.wait_closed()


async def lauf():
    stopps = ["STOPP:WURZEL", "SCHLAFEN", "LUECKE", "VORLEGEN", "RUHE"]
    for flags in itertools.product((False, True), repeat=5):
        if flags == frei:
            fordere(tor(flags) == "WEITER", flags)
        else:
            fordere(await sende(None, flags, 1, 2, 3) == stopps[flags.index(False)], flags)
    fordere(tor((1,) + frei[1:]) == "UNGUELTIG", "Typ")
    async with await asyncio.start_server(dienst, "127.0.0.1", 0) as server:
        adresse = server.sockets[0].getsockname()
        for nr, (a, b) in enumerate(itertools.product(range(1, 10), repeat=2), 1):
            antwort = await sende(adresse, frei, nr, a, b)
            fordere(antwort == (nr, b, (a+b-1)%9+1), antwort)
            fordere(pruefe(nr, a, b, antwort) == "OK", nr)
    a, b = 2, 3
    for i in range(1, 25):
        a, b = b, ruf("vorwert", a, b)
        fordere(((a,b) == (2,3)) == (i == 24), i)
    for daten, grund in [((1,3,5), "FALSCHER BEZUG"), ((25,4,6), "FALSCHE UEBERGABE"),
                         ((25,3,6), "FALSCHER WERT"), ((25,3,0), "UNGUELTIG"),
                         ((25,True,5), "UNGUELTIG")]:
        fordere(pruefe(25, a, b, daten) == grund, daten)
    print("32 Torfälle + Typgrenze, 81 HTTP-Paare, Periode 24 und 5 Gegenproben bestanden")


if __name__ == "__main__":
    asyncio.run(asyncio.wait_for(lauf(), 15))
