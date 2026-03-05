import { describe, it, expect, mock } from "bun:test";
import { PassThrough } from "stream";
import { 
  SerialBridge,
  createParser,
  LineProtocolParser,
  ByteDelimitedProtocolParser,
  FixedLengthProtocolParser
} from "../src/index.js";

describe("Protocol Parsers", () => {
  it("LineParser should split chunks on newline delimiters", async () => {
    const parser = createParser({ type: "line", delimiter: "\n" });
    const chunks = [Buffer.from("hello\nwor"), Buffer.from("ld\r\n\n")];
    const frames: Buffer[] = [];
    
    parser.on("data", (chunk) => frames.push(chunk));
    chunks.forEach(chunk => parser.write(chunk));
    parser.end();

    expect(frames).toEqual([
      Buffer.from("hello"),
      Buffer.from("world\r"),
      Buffer.from("")
    ]);
  });

  it("ByteDelimitedParser should emit frames between start/end bytes", () => {
    const parser = createParser({ 
      type: "byte-delimited",
      startByte: 0xAA,
      endByte: 0xBB,
      includeDelimiters: false
    });
    
    const input = Buffer.from([0x01, 0xAA, 0x02, 0x03, 0xBB, 0xAA, 0x04, 0xBB]);
    const frames: Buffer[] = [];
    
    parser.on("data", frame => frames.push(frame));
    parser.write(input);
    
    expect(frames).toEqual([
      Buffer.from([0x02, 0x03]),
      Buffer.from([0x04])
    ]);
  });

  it("FixedLengthParser should accumulate exact frame sizes", () => {
    const parser = createParser({ type: "fixed-length", frameSize: 4 });
    const chunks = [
      Buffer.from("AB"),
      Buffer.from("CD"),
      Buffer.from("EFGH")
    ];
    
    const frames: Buffer[] = [];
    parser.on("data", frame => frames.push(frame));
    chunks.forEach(chunk => parser.write(chunk));
    
    expect(frames).toEqual([
      Buffer.from("ABCD"),
      Buffer.from("EFGH")
    ]);
  });
});

describe("Parser Factory", () => {
  it("createParser should return correct parser type for each config", () => {
    const lineParser = createParser({ type: "line" });
    const byteParser = createParser({ type: "byte-delimited", startByte: 0xAA, endByte: 0xBB });
    const fixedParser = createParser({ type: "fixed-length", frameSize: 8 });

    expect(lineParser).toBeInstanceOf(LineProtocolParser);
    expect(byteParser).toBeInstanceOf(ByteDelimitedProtocolParser);
    expect(fixedParser).toBeInstanceOf(FixedLengthProtocolParser);
  });
});

describe("SerialBridge Integration", () => {
  it("should emit parsed data events through mock port", async () => {
    const mockPort = new PassThrough();
    const bridge = new SerialBridge(
      { path: "mock", baudRate: 9600 },
      { type: "line", delimiter: "\n" }
    );

    // @ts-expect-error - Replace internal port with mock stream
    bridge.port = mockPort;
    
    const framePromise = new Promise<ParsedFrame>(resolve => {
      bridge.on("data", resolve);
    });
    
    mockPort.write(Buffer.from("test\n"));
    const frame = await framePromise;

    expect(frame.raw).toEqual(Buffer.from("test\n"));
    expect(frame.protocol).toBe("line");
    expect(frame.data).toBe("test");
    expect(frame.timestamp).toBeInstanceOf(Date);
  });
});