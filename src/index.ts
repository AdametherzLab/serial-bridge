export type {
  SerialPortConfig,
  LineProtocolConfig,
  ByteProtocolConfig,
  FixedProtocolConfig,
  ProtocolConfig,
  DataFrameEvent,
  ErrorEvent,
  BridgeEventMap,
} from './types.js';

export {
  SerialBridgeError,
  PortError,
  ProtocolError,
  ConfigurationError,
} from './types.js';

export { SerialBridge } from './bridge.js';

export {
  createParser,
  LineProtocolParser,
  ByteDelimitedProtocolParser,
  FixedLengthProtocolParser,
} from './protocol.js';