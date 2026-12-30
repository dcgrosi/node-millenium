"""GroNetz – lokale HTTP-Probe mit dem GroCode-Originalinterpreter."""
import asyncio
import importlib.util
import itertools
import math
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("gro", sys.argv[1])
gro = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gro)
kern = gro.Läufer()
kern.laufe(gro.lese(Path(__file__).with_name("GroNetz.gro").read_text(encoding="utf8")))


def schritt(offen, ablauf, frei):
    return kern.rufe("schritt", [offen, ablauf, frei], 1)


async def probe():
    for flags in itertools.product([False, True], repeat=3):
        offen, ablauf, frei = flags
        soll = "ENDE" if not offen or ablauf else ("SENDEN" if frei else "WARTEN")
        assert schritt(*flags) == soll
    assert kern.rufe("mittel", [0, 0], 1) is None
    assert math.isclose(kern.rufe("mittel", [200, 11], 1), 200 / 11)
    fertig = asyncio.get_running_loop().create_future()

    async def antwort(reader, writer):
        try:
            await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 2)
            writer.write(b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\nWelcome!")
            for _ in range(2):
                zustand = schritt(not writer.is_closing(), False,
                                   writer.transport.get_write_buffer_size() == 0)
                if zustand == "WARTEN":
                    try:
                        await asyncio.wait_for(writer.drain(), 1)
                    except asyncio.TimeoutError:
                        zustand = schritt(True, True, False)
                    else:
                        zustand = schritt(not writer.is_closing(), False, True)
                if zustand != "SENDEN":
                    break
                writer.write(b"ping")
                await asyncio.wait_for(writer.drain(), 1)
        finally:
            writer.close()
            await writer.wait_closed()
            fertig.set_result(True)

    async with await asyncio.start_server(antwort, "127.0.0.1", 0) as server:
        reader, writer = await asyncio.open_connection(*server.sockets[0].getsockname())
        try:
            writer.write(b"GET / HTTP/1.1\r\nHost: localhost\r\n\r\n")
            await writer.drain()
            data = await reader.read()
            assert data.split(b"\r\n\r\n")[1] == b"Welcome!pingping"
            await fertig
        finally:
            writer.close()
            await writer.wait_closed()
    print("8 Zustände, 2 Mittelwertproben und HTTP-Rückweg mit EOF bestanden")


async def main():
    await asyncio.wait_for(probe(), 5)


if __name__ == "__main__":
    asyncio.run(main())