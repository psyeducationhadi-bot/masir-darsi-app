#!/usr/bin/env python3
"""Add a valid local-header padding field so one stored ZIP entry is aligned."""

from __future__ import annotations

import struct
import sys
import zipfile
from pathlib import Path


def main() -> None:
    if len(sys.argv) != 4:
        raise SystemExit("usage: align_zip_entry.py APK ENTRY ALIGNMENT")

    apk = Path(sys.argv[1])
    entry_name = sys.argv[2]
    alignment = int(sys.argv[3])

    with zipfile.ZipFile(apk) as archive:
        info = archive.getinfo(entry_name)
        header_offset = info.header_offset

    data = bytearray(apk.read_bytes())
    if data[header_offset : header_offset + 4] != b"PK\x03\x04":
        raise SystemExit("invalid local ZIP header")

    name_length, extra_length = struct.unpack_from("<HH", data, header_offset + 26)
    content_offset = header_offset + 30 + name_length + extra_length
    remainder = content_offset % alignment
    if remainder == 0:
        print(f"{entry_name}: already aligned to {alignment}")
        return

    # ZIP extra fields require a four-byte tag/length header. Pick a payload
    # length whose complete field moves the content onto the requested boundary.
    total_padding = (-content_offset) % alignment
    while total_padding < 4:
        total_padding += alignment
    payload_length = total_padding - 4
    padding = struct.pack("<HH", 0xFFFF, payload_length) + bytes(payload_length)

    insertion_offset = content_offset
    data[insertion_offset:insertion_offset] = padding
    struct.pack_into("<H", data, header_offset + 28, extra_length + total_padding)

    eocd_offset = data.rfind(b"PK\x05\x06")
    if eocd_offset < 0:
        raise SystemExit("ZIP end-of-central-directory record not found")
    old_directory_offset = struct.unpack_from("<I", data, eocd_offset + 16)[0]
    directory_offset = old_directory_offset + total_padding
    struct.pack_into("<I", data, eocd_offset + 16, directory_offset)

    cursor = directory_offset
    while data[cursor : cursor + 4] == b"PK\x01\x02":
        central_name_length, central_extra_length, comment_length = struct.unpack_from(
            "<HHH", data, cursor + 28
        )
        local_offset = struct.unpack_from("<I", data, cursor + 42)[0]
        if local_offset >= insertion_offset:
            struct.pack_into("<I", data, cursor + 42, local_offset + total_padding)
        cursor += 46 + central_name_length + central_extra_length + comment_length

    apk.write_bytes(data)
    print(
        f"{entry_name}: added {total_padding} local-header bytes; "
        f"content aligned to {alignment}"
    )


if __name__ == "__main__":
    main()
