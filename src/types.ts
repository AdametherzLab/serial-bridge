/** * Core type definitions for serial-bridge package.
 * @module types
 */

/** Configuration options for a serial port connection */
export interface SerialPortConfig {
  /** Path to the serial port device (e.g., '/dev/ttyUSB0' or 'COM3') */
  readonly path: string;
  /** Baud rate (must be positive integer, e.g., 9600) */
  readonly baudRate: number;
  /** Data bits configuration (5-8), defaults to 8 */
  readonly dataBits?: 5 | 6 | 7 | 8;
  /** Stop bits configuration (1 or 2), defaults to 1 */
  readonly stopBits?: 1 | 2;
  /** Parity checking mode, defaults to 'none' */
  readonly parity?: 'none' | 'even' | 'odd' | 'mark' | 'space';
  /** Enable hardware flow control (RTS/CTS), defaults to false */
  readonly rtscts?: boolean;
  /** Enable software flow control (XON), defaults to false */
  readonly xon?: boolean;
  /** Enable software flow control (XOFF), defaults to false */
  readonly xoff?: boolean;
  /** Automatically open port on initialization, defaults to true */
  readonly autoOpen?: boolean;
}

/** Protocol configuration for line-delimited data */
export interface LineProtocolConfig {
  readonly type: 'line';
  /** Delimiter sequence (string or Buffer), defaults to '\n' */
  readonly delimiter: string | Buffer;
  /** Text encoding for string delimiter conversion, defaults to 'utf8' */
  readonly encoding?: BufferEncoding;
  /** Include delimiter in parsed output, defaults to false */
  readonly includeDelimiter?: boolean;
}

/** Protocol configuration for byte-delimited frames */
export interface ByteProtocolConfig {
  readonly type: 'byte';
  /** Required start byte sequence (Buffer) */
  readonly start: Buffer;
  /** Required end byte sequence (Buffer) */
  readonly end: Buffer;
  /** Include start/end markers in output, defaults to false */
  readonly includeMarkers?: boolean;
}

/** Protocol configuration for fixed-length frames */
export interface FixedProtocolConfig {
  readonly type: 'fixed';
  /** Exact frame size in bytes (must be positive integer) */
  readonly frameSize: number;
}

/** Union type of supported protocol configurations */
export type ProtocolConfig =
  | LineProtocolConfig
  | ByteProtocolConfig
  | FixedProtocolConfig;

/** Payload structure for parsed data frame events */
export interface DataFrameEvent {
  /** Source serial port path */
  readonly port: string;
  /** Parsed data buffer */
  readonly data: Buffer;
  /** Event timestamp in milliseconds */
  readonly timestamp: number;
}

/** Payload structure for error events */
export interface ErrorEvent {
  /** Source serial port path */
  readonly port: string;
  /** Error instance */
  readonly error: Error;
  /** Optional context description */
  readonly context?: string;
}

/** Event emitter type map for serial bridge */
export interface BridgeEventMap {
  data: [frame: DataFrameEvent];
  error: [error: ErrorEvent];
  open: [port: string];
  close: [port: string];
  drain: [port: string];
}

/** Base error class for all serial-bridge exceptions */
export class SerialBridgeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SerialBridgeError';
  }
}

/** Error during serial port configuration or operation */
export class PortError extends SerialBridgeError {
  constructor(
    public readonly port: string,
    message: string
  ) {
    super(`[${port}] ${message}`);
    this.name = 'PortError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Error during protocol parsing operations */
export class ProtocolError extends SerialBridgeError {
  constructor(
    public readonly rawData: Buffer,
    message: string
  ) {
    super(`Protocol error: ${message}`);
    this.name = 'ProtocolError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Error for invalid configuration values */
export class ConfigurationError extends SerialBridgeError {
  constructor(
    public readonly field: string,
    message: string
  ) {
    super(`Configuration error in "${field}": ${message}`);
    this.name = 'ConfigurationError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}