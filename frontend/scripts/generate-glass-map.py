"""Generate the 2x displacement texture for the 80 CSS px glass lens.

A vertical viewing ray enters an oblate glass cap (IOR 1.5). Snell's law
bends it toward the normal; intersect that ray with a plane behind the cap.
This is a single refracting interface approximation, not full ray tracing.
R/G encode signed source-pixel offsets for SVG scale=48, in sRGB.
"""
from pathlib import Path
import math
import struct
import zlib

SIZE = 160
RADIUS = 36
HEIGHT = 16
PLANE_DISTANCE = 20
IOR = 1.5
SCALE = 48


def displacement(radius):
    r = min(radius, 0.9999)
    height = HEIGHT * math.sqrt(1 - r * r)
    slope = HEIGHT / RADIUS * r / math.sqrt(1 - r * r)
    incidence = math.atan(slope)
    transmitted = math.asin(math.sin(incidence) / IOR)
    return (PLANE_DISTANCE + height) * math.tan(incidence - transmitted)


assert displacement(0) == 0
assert displacement(0.2) < displacement(0.6) < displacement(0.9) < displacement(0.99)
assert displacement(1) < SCALE / 2
rows = []
for y in range(SIZE):
    row = bytearray([0])
    for x in range(SIZE):
        dx, dy = (x + 0.5 - SIZE / 2) / (RADIUS * 2), (y + 0.5 - SIZE / 2) / (RADIUS * 2)
        r = math.hypot(dx, dy)
        shift = displacement(r) if 0 < r < 1 else 0
        red = round(255 * (0.5 - (dx / r * shift if r else 0) / SCALE))
        green = round(255 * (0.5 - (dy / r * shift if r else 0) / SCALE))
        row.extend((red, green, 128, 255))
    rows.append(row)


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


output = Path(__file__).resolve().parents[1] / 'src/features/works/components/glass-displacement.png'
output.write_bytes(
    b'\x89PNG\r\n\x1a\n'
    + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0))
    + chunk(b'IDAT', zlib.compress(b''.join(rows), 9))
    + chunk(b'IEND', b'')
)
print('Snell lens map generated; radial offsets:', [round(displacement(r), 2) for r in (0, .2, .6, .9, .99)])
