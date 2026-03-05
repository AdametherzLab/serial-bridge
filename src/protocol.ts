import { Transform, type TransformCallback } from 'stream';
import {
  type ProtocolConfig,
  type LineProtocolConfig,
  type ByteProtocolConfig,
  type FixedProtocolConfig,
  ProtocolError,
  ConfigurationError,
} from './types.js';

class LineProtocolParser extends Transform {
  private buffer: Buffer;
  private readonly delimiter: Buffer;
  private readonly includeDelimiter: boolean;

  constructor(config: LineProtocolConfig) {
    super({ objectMode: false, allowHalfOpen: false });
    let delimiter: Buffer;
    if (typeof config.delimiter === 'string') {
      const encoding = config.encoding ?? 'utf8';
      delimiter = Buffer.from(config.delimiter, encoding);
    } else {
      delimiter = config.delimiter;
    }

    if (delimiter.length === 0) {
      throw new ConfigurationError('delimiter', 'Delimiter cannot be empty');
    }

    this.delimiter = delimiter;
    this.includeDelimiter = config.includeDelimiter ?? false;
    this.buffer = Buffer.alloc(0);
  }

  _transform(chunk: Buffer, _: BufferEncoding, done: TransformCallback): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    let delimiterPos: number;

    while ((delimiterPos = this.buffer.indexOf(this.delimiter)) !== -1) {
      const frameEnd = delimiterPos + this.delimiter.length;
      const frame = this.buffer.subarray(0, this.includeDelimiter ? frameEnd : delimiterPos);
      this.push(frame);
      this.buffer = this.buffer.subarray(frameEnd);
    }

    done();
  }

  _flush(done: TransformCallback): void {
    if (this.buffer.length > 0) this.push(this.buffer);
    done();
  }
}

class ByteDelimitedProtocolParser extends Transform {
  private buffer: Buffer;
  private readonly start: Buffer;
  private readonly end: Buffer;
  private readonly includeMarkers: boolean;
  private isInFrame: boolean;

  constructor(config: ByteProtocolConfig) {
    super({ objectMode: false, allowHalfOpen: false });
    if (config.start.length === 0 || config.end.length === 0) {
      throw new ConfigurationError('start/end', 'Start and end sequences must be non-empty');
    }

    this.start = config.start;
    this.end = config.end;
    this.includeMarkers = config.includeMarkers ?? false;
    this.buffer = Buffer.alloc(0);
    this.isInFrame = false;
  }

  _transform(chunk: Buffer, _: BufferEncoding, done: TransformCallback): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);

    while (true) {
      if (!this.isInFrame) {
        const startIdx = this.buffer.indexOf(this.start);
        if (startIdx === -1) {
          this.buffer = Buffer.alloc(0);
          break;
        }
        this.buffer = this.buffer.subarray(startIdx);
        this.isInFrame = true;
      }

      if (this.isInFrame) {
        const endIdx = this.buffer.indexOf(this.end);
        if (endIdx === -1) break;

        const frame = this.buffer.subarray(
          this.includeMarkers ? 0 : this.start.length,
          endIdx + (this.includeMarkers ? this.end.length : 0)
        );
        this.push(frame);
        this.buffer = this.buffer.subarray(endIdx + this.end.length);
        this.isInFrame = false;
      }
    }

    done();
  }

  _flush(done: TransformCallback): void {
    if (this.isInFrame) {
      this.emit('error', new ProtocolError(this.buffer, 'Unterminated frame'));
    }
    done();
  }
}

class FixedLengthProtocolParser extends Transform {
  private buffer: Buffer;
  private readonly frameSize: number;

  constructor(config: FixedProtocolConfig) {
    super({ objectMode: false, allowHalfOpen: false });
    if (!Number.isInteger(config.frameSize) || config.frameSize < 1) {
      throw new ConfigurationError('frameSize', 'Must be a positive integer');
    }

    this.frameSize = config.frameSize;
    this.buffer = Buffer.alloc(0);
  }

  _transform(chunk: Buffer, _: BufferEncoding, done: TransformCallback): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);

    while (this.buffer.length >= this.frameSize) {
      const frame = this.buffer.subarray(0, this.frameSize);
      this.push(frame);
      this.buffer = this.buffer.subarray(this.frameSize);
    }

    done();
  }

  _flush(done: TransformCallback): void {
    if (this.buffer.length > 0) {
      this.emit('error', new ProtocolError(
        this.buffer,
        `Remaining bytes (${this.buffer.length}) not multiple of ${this.frameSize}`
      ));
    }
    done();
  }
}

/**
 * Creates a protocol parser Transform stream based on the given configuration.
 * @param config - Protocol configuration specifying frame detection rules
 * @returns Configured Transform stream that emits parsed data frames as Buffers
 * @throws {ConfigurationError} On invalid configuration parameters
 * @example
 * const lineParser = createParser({ type: 'line', delimiter: '\n' });
 * serialPort.pipe(lineParser).on('data', frame => console.log(frame));
 */
export function createParser(config: ProtocolConfig): Transform {
  switch (config.type) {
    case 'line':
      return new LineProtocolParser(config);
    case 'byte':
      return new ByteDelimitedProtocolParser(config);
    case 'fixed':
      return new FixedLengthProtocolParser(config);
    default:
      throw new ConfigurationError('type', `Unknown protocol type: ${(config as ProtocolConfig).type}`);
  }
}