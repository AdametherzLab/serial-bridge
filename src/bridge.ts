import { EventEmitter } from 'events';
// REMOVED external import: import { SerialPort } from 'serialport';
// REMOVED external import: import { ReadlineParser } from '@serialport/parser-readline';
// REMOVED external import: import { ByteLengthParser } from '@serialport/parser-byte-length';
import { Transform } from 'stream';
import type {
  SerialPortConfig,
  ProtocolConfig,
  DataFrameEvent,
  ErrorEvent,
  PortError,
  ConfigurationError,
} from './types.js';

type ProtocolParser = ReadlineParser | ByteLengthParser | Transform;

class ByteProtocolParser extends Transform {
  private buffer = Buffer.alloc(0);
  constructor(
    private readonly start: Buffer,
    private readonly end: Buffer,
    private readonly includeMarkers: boolean,
  ) {
    super({ readableObjectMode: true });
  }

  _transform(chunk: Buffer, _: BufferEncoding, done: TransformCallback) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    this.processBuffer();
    done();
  }

  private processBuffer() {
    while (true) {
      const startIdx = this.buffer.indexOf(this.start);
      if (startIdx === -1) {
        this.buffer = Buffer.alloc(0);
        break;
      }

      const remaining = this.buffer.subarray(startIdx + this.start.length);
      const endIdx = remaining.indexOf(this.end);
      if (endIdx === -1) break;

      const frameEnd = startIdx + this.start.length + endIdx + this.end.length;
      const frameStart = this.includeMarkers ? startIdx : startIdx + this.start.length;
      const frameEndPos = this.includeMarkers ? frameEnd : frameEnd - this.end.length;

      if (frameStart > frameEndPos) {
        this.buffer = this.buffer.subarray(frameEnd);
        continue;
      }

      this.push(this.buffer.subarray(frameStart, frameEndPos));
      this.buffer = this.buffer.subarray(frameEnd);
    }
  }
}

export class SerialBridge extends EventEmitter {
  private port: SerialPort;
  private parser!: ProtocolParser;
  private isDestroyed = false;

  constructor(
    public readonly portConfig: SerialPortConfig,
    public readonly protocolConfig: ProtocolConfig,
  ) {
    super();

    this.validateConfigs();
    this.port = this.createSerialPort();
    this.configureParser();
    this.setupEventHandlers();
  }

  private validateConfigs() {
    if (!this.portConfig.path) {
      throw new ConfigurationError('path', 'Serial port path is required');
    }
    if (!Number.isInteger(this.portConfig.baudRate) || this.portConfig.baudRate <= 0) {
      throw new ConfigurationError('baudRate', 'Must be a positive integer');
    }

    switch (this.protocolConfig.type) {
      case 'line':
        if (!this.protocolConfig.delimiter) {
          throw new ConfigurationError('delimiter', 'Required for line protocol');
        }
        break;
      case 'byte':
        if (!this.protocolConfig.start || !this.protocolConfig.end) {
          throw new ConfigurationError('start/end', 'Both markers required');
        }
        break;
      case 'fixed':
        if (!Number.isInteger(this.protocolConfig.frameSize) || this.protocolConfig.frameSize <= 0) {
          throw new ConfigurationError('frameSize', 'Must be a positive integer');
        }
        break;
    }
  }

  private createSerialPort(): SerialPort {
    return new SerialPort({
      path: this.portConfig.path,
      baudRate: this.portConfig.baudRate,
      dataBits: this.portConfig.dataBits ?? 8,
      stopBits: this.portConfig.stopBits ?? 1,
      parity: this.portConfig.parity ?? 'none',
      rtscts: this.portConfig.rtscts ?? false,
      xon: this.portConfig.xon ?? false,
      xoff: this.portConfig.xoff ?? false,
      autoOpen: this.portConfig.autoOpen ?? true,
    });
  }

  private configureParser() {
    switch (this.protocolConfig.type) {
      case 'line': {
        const delimiter = Buffer.isBuffer(this.protocolConfig.delimiter)
          ? this.protocolConfig.delimiter
          : Buffer.from(
              this.protocolConfig.delimiter,
              this.protocolConfig.encoding ?? 'utf8',
            );

        this.parser = new ReadlineParser({
          delimiter,
          encoding: null,
          includeDelimiter: this.protocolConfig.includeDelimiter,
        });
        break;
      }
      case 'byte':
        this.parser = new ByteProtocolParser(
          this.protocolConfig.start,
          this.protocolConfig.end,
          this.protocolConfig.includeMarkers ?? false,
        );
        break;
      case 'fixed':
        this.parser = new ByteLengthParser({
          length: this.protocolConfig.frameSize,
        });
        break;
    }

    this.port.pipe(this.parser);
  }

  private setupEventHandlers() {
    this.parser.on('data', (data: Buffer) => {
      this.emitDataFrame(data);
    });

    this.port.on('open', () => {
      this.emit('open', this.portConfig.path);
    });

    this.port.on('close', () => {
      this.emit('close', this.portConfig.path);
    });

    this.port.on('error', (err) => {
      this.emitError('port_error', err);
    });

    this.port.on('data', (data) => {
      this.emit('raw', data);
    });
  }

  private emitDataFrame(data: Buffer) {
    const frame: DataFrameEvent = {
      port: this.portConfig.path,
      data,
      timestamp: Date.now(),
    };
    this.emit('data', frame);
  }

  private emitError(context: string, error: Error) {
    const errorEvent: ErrorEvent = {
      port: this.portConfig.path,
      error: new PortError(this.portConfig.path, `${context}: ${error.message}`),
      context,
    };
    this.emit('error', errorEvent);
  }

  /** Open the serial port connection */
  async open(): Promise<void> {
    if (this.isDestroyed) throw new PortError(this.portConfig.path, 'Bridge is destroyed');
    if (this.port.isOpen) return;

    return new Promise((resolve, reject) => {
      this.port.open((err) => {
        if (err) {
          reject(new PortError(this.portConfig.path, `Open failed: ${err.message}`));
        } else {
          resolve();
        }
      });
    });
  }

  /** Close the serial port connection */
  async close(): Promise<void> {
    if (!this.port.isOpen || this.isDestroyed) return;

    return new Promise((resolve, reject) => {
      this.port.close((err) => {
        if (err) {
          reject(new PortError(this.portConfig.path, `Close failed: ${err.message}`));
        } else {
          this.isDestroyed = true;
          this.parser.destroy();
          resolve();
        }
      });
    });
  }

  /** Check if port is currently open */
  isOpen(): boolean {
    return this.port.isOpen && !this.isDestroyed;
  }

  /** Write data to the serial port */
  async write(data: Buffer): Promise<void> {
    if (!this.isOpen()) {
      throw new PortError(this.portConfig.path, 'Port is not open');
    }

    return new Promise((resolve, reject) => {
      this.port.write(data, (err) => {
        if (err) {
          reject(new PortError(this.portConfig.path, `Write failed: ${err.message}`));
        } else {
          resolve();
        }
      });
    });
  }
}