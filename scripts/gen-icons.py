import zlib, struct, os

# 生成 PWA 图标：teal(#0d9488) 底 + 白色十字（医疗意象）
# 仅用标准库，输出合法 RGB PNG。

def make_png(path, N):
    teal = (13, 148, 136)
    white = (255, 255, 255)
    t = max(1, int(N * 0.18))      # 十字臂宽
    L = int(N * 0.62)               # 十字臂长
    cx = cy = N // 2
    raw = bytearray()
    for y in range(N):
        raw.append(0)               # 每行 filter type 0
        for x in range(N):
            in_v = abs(x - cx) <= t // 2 and abs(y - cy) <= L // 2
            in_h = abs(y - cy) <= t // 2 and abs(x - cx) <= L // 2
            c = white if (in_v or in_h) else teal
            raw += bytes(c)
    comp = zlib.compress(bytes(raw), 9)

    def chunk(typ, data):
        return (struct.pack(">I", len(data)) + typ + data
                + struct.pack(">I", zlib.crc32(typ + data) & 0xffffffff))

    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", N, N, 8, 2, 0, 0, 0)  # 8bit, RGB
    png = sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", comp) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)
    print("written", path, N, "x", N)

make_png("public/icons/icon-192.png", 192)
make_png("public/icons/icon-512.png", 512)
