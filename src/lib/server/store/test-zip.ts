import { crc32, deflateRawSync } from 'node:zlib';

/** Builds ZIP files for tests, also broken ones. Never used by the app. */
export type Part = {
	name: string | Buffer;
	data?: string | Buffer;
	stored?: boolean;
	mode?: number;
	flags?: number;
	/** announce a wrong size or checksum */
	size?: number;
	crc?: number;
};

export function makeZip(parts: Part[]): Buffer {
	const locals: Buffer[] = [];
	const central: Buffer[] = [];
	let offset = 0;
	for (const part of parts) {
		const name = Buffer.from(part.name as string);
		const data = Buffer.from((part.data ?? '') as string);
		const packed = part.stored ? data : deflateRawSync(data);
		const head = Buffer.alloc(26);
		head.writeUInt16LE(20, 0);
		head.writeUInt16LE(part.flags ?? 0x800, 2);
		head.writeUInt16LE(part.stored ? 0 : 8, 4);
		head.writeUInt32LE(part.crc ?? crc32(data), 10);
		head.writeUInt32LE(packed.length, 14);
		head.writeUInt32LE(part.size ?? data.length, 18);
		head.writeUInt16LE(name.length, 22);
		const local = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), head, name, packed]);
		const tail = Buffer.alloc(14);
		tail.writeUInt32LE(((part.mode ?? 0o100644) << 16) >>> 0, 6);
		tail.writeUInt32LE(offset, 10);
		central.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 3]), head, tail, name);
		locals.push(local);
		offset += local.length;
	}
	const directory = Buffer.concat(central);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(parts.length, 8);
	end.writeUInt16LE(parts.length, 10);
	end.writeUInt32LE(directory.length, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...locals, directory, end]);
}
