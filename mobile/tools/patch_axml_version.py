#!/usr/bin/env python3
"""Patch versionCode/versionName in a compiled Android binary manifest in-place."""

from __future__ import annotations

import struct
import sys
from pathlib import Path

RES_STRING_POOL_TYPE = 0x0001
RES_XML_RESOURCE_MAP_TYPE = 0x0180
RES_XML_START_ELEMENT_TYPE = 0x0102
VERSION_CODE_RES_ID = 0x0101021B
VERSION_NAME_RES_ID = 0x0101021C


def u16(data: bytes | bytearray, offset: int) -> int:
    return struct.unpack_from('<H', data, offset)[0]


def u32(data: bytes | bytearray, offset: int) -> int:
    return struct.unpack_from('<I', data, offset)[0]


def utf16_length(data: bytes | bytearray, offset: int) -> tuple[int, int]:
    first = u16(data, offset)
    if first & 0x8000:
        return ((first & 0x7FFF) << 16) | u16(data, offset + 2), 4
    return first, 2


def main(source: Path, destination: Path, code: int, name: str) -> None:
    data = bytearray(source.read_bytes())
    if u16(data, 0) != 0x0003:
        raise SystemExit('not an Android binary XML file')

    string_pool_offset = -1
    string_offsets: list[int] = []
    strings_start = 0
    resource_ids: list[int] = []
    chunks: list[tuple[int, int, int]] = []

    cursor = 8
    while cursor < len(data):
        chunk_type = u16(data, cursor)
        header_size = u16(data, cursor + 2)
        chunk_size = u32(data, cursor + 4)
        if chunk_size < header_size or cursor + chunk_size > len(data):
            raise SystemExit(f'invalid chunk at {cursor}')
        chunks.append((cursor, chunk_type, chunk_size))
        if chunk_type == RES_STRING_POOL_TYPE:
            string_pool_offset = cursor
            count = u32(data, cursor + 8)
            strings_start = u32(data, cursor + 20)
            string_offsets = [u32(data, cursor + header_size + index * 4) for index in range(count)]
        elif chunk_type == RES_XML_RESOURCE_MAP_TYPE:
            resource_ids = [u32(data, cursor + header_size + index * 4) for index in range((chunk_size - header_size) // 4)]
        cursor += chunk_size

    if string_pool_offset < 0 or not string_offsets:
        raise SystemExit('string pool not found')

    def read_string(index: int) -> str:
        absolute = string_pool_offset + strings_start + string_offsets[index]
        length, prefix = utf16_length(data, absolute)
        start = absolute + prefix
        return bytes(data[start:start + length * 2]).decode('utf-16le')

    def replace_same_length(index: int, value: str) -> None:
        absolute = string_pool_offset + strings_start + string_offsets[index]
        length, prefix = utf16_length(data, absolute)
        encoded = value.encode('utf-16le')
        if len(encoded) != length * 2:
            raise SystemExit('new versionName must have the same UTF-16 length as the old value')
        start = absolute + prefix
        data[start:start + len(encoded)] = encoded

    found_code = False
    found_name = False
    old_name = None
    for chunk_offset, chunk_type, _ in chunks:
        if chunk_type != RES_XML_START_ELEMENT_TYPE:
            continue
        attribute_start = u16(data, chunk_offset + 24)
        attribute_size = u16(data, chunk_offset + 26)
        attribute_count = u16(data, chunk_offset + 28)
        first_attribute = chunk_offset + 16 + attribute_start
        for index in range(attribute_count):
            attribute = first_attribute + index * attribute_size
            name_index = u32(data, attribute + 4)
            resource_id = resource_ids[name_index] if name_index < len(resource_ids) else 0
            if resource_id == VERSION_CODE_RES_ID:
                old_code = u32(data, attribute + 16)
                struct.pack_into('<I', data, attribute + 16, code)
                found_code = True
                print(f'versionCode: {old_code} -> {code}')
            elif resource_id == VERSION_NAME_RES_ID:
                value_index = u32(data, attribute + 8)
                if value_index == 0xFFFFFFFF:
                    value_index = u32(data, attribute + 16)
                old_name = read_string(value_index)
                replace_same_length(value_index, name)
                found_name = True
                print(f'versionName: {old_name} -> {name}')

    if not found_code or not found_name:
        raise SystemExit(f'version attributes missing: code={found_code}, name={found_name}')
    destination.write_bytes(data)


if __name__ == '__main__':
    if len(sys.argv) != 5:
        raise SystemExit('usage: patch_axml_version.py INPUT OUTPUT VERSION_CODE VERSION_NAME')
    main(Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3]), sys.argv[4])
