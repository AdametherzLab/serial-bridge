# serial-bridge 🌉🔌

[![CI](https://github.com/AdametherzLab/serial-bridge/actions/workflows/ci.yml/badge.svg)](https://github.com/AdametherzLab/serial-bridge/actions)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Robust serial port toolkit** for bridging USB sensors and Arduino devices with configurable protocol parsing. Perfect for IoT projects, environmental monitoring, and hardware hacking.

## Features ✨
- ✅ Real-time serial communication with automatic reconnection
- 🧩 Three parsing protocols: Line-based, Byte-delimited, Fixed-length
- 🚦 Type-safe events for data frames and errors
- ⚡ Bun/Node.js 20+ compatible (ESM-only architecture)
- 🛡️ Comprehensive error handling with recovery strategies

## Installation 💻
```bash
# Using npm
npm install @adametherzlab/serial-bridge

# Using Bun
bun add @adametherzLab/serial-bridge
```

## Quick Start 🚀
```typescript
// REMOVED external import: import { SerialBridge, createParser } from '@adametherzlab/serial-bridge';

// Connect to Arduino Uno with line-based protocol
const bridge = new SerialBridge({
  path: '/dev/cu.usbmodem14201',
  baudRate: 9600,
  protocol: { type: 'line', delimiter: '\n' }
});

bridge.open();

// Receive parsed data frames
bridge.on('dataFrame', (frame: Buffer) => {
  console.log(`Sensor reading: ${frame.toString()}`);
});

// Handle errors
bridge.on('error', (err) => {
  console.error(`Bridge error: ${err.message}`);
});
```

## API Reference 📚

### `SerialBridge` Class
```typescript
interface SerialPortConfig {
  path: string;           // Device path (e.g., '/dev/ttyUSB0')
  baudRate: number;       // Baud rate (default: 9600)
  protocol: ProtocolConfig; // Parsing configuration
}

const bridge = new SerialBridge(config: SerialPortConfig);
```

| Method         | Description                          | Example                          |
|----------------|--------------------------------------|----------------------------------|
| `open()`       | Connect to serial port               | `bridge.open();`                 |
| `close()`      | Disconnect and cleanup               | `bridge.close();`                |
| `write(data)`  | Send Buffer/Uint8Array               | `bridge.write(Buffer.from('A'));`|
| `isOpen`       | Connection status (read-only)        | `if (bridge.isOpen) {...}`       |

### Events
```typescript
bridge.on('dataFrame', (frame: Buffer) => { /* New data frame */ });
bridge.on('error', (err: SerialBridgeError) => { /* Protocol/IO errors */ });
bridge.on('open', () => { /* Connection established */ });
bridge.on('close', () => { /* Connection closed */ });
```

### Protocol Parsers
```typescript
// Line-based (Arduino Serial.println)
createParser({ type: 'line', delimiter: '\n' });

// Byte-delimited (0xAA header)
createParser({ type: 'byte', delimiter: 0xaa });

// Fixed-length (8-byte frames)
createParser({ type: 'fixed', frameLength: 8 });
```

## Advanced Usage 🔧
**Industrial sensor monitoring** with fixed-length frames and error recovery:
```typescript
// REMOVED external import: import { SerialBridge, createParser } from '@adametherzlab/serial-bridge';

const tempSensor = new SerialBridge({
  path: '/dev/ttySENSOR0',
  baudRate: 115200,
  protocol: {
    type: 'fixed',
    frameLength: 4  // 4-byte temperature readings
  }
});

tempSensor.on('dataFrame', (frame: Buffer) => {
  const temperature = frame.readFloatBE(0);
  console.log(`Current temp: ${temperature.toFixed(1)}°C`);
});

// Exponential backoff on errors
let retries = 0;
tempSensor.on('error', async (err) => {
  console.error(`Sensor error: ${err.message}`);
  await new Promise(r => setTimeout(r, 2 ** retries * 100));
  retries = Math.min(retries + 1, 5);
  tempSensor.open();
});
```

## Troubleshooting 🚑
**Permission Denied on Linux/Mac**
```bash
# Add user to dialout group
sudo usermod -a -G dialout $USER

# Or set temporary permissions
sudo chmod 666 /dev/ttyUSB0
```

**Missing Native Bindings**
```bash
# For Node.js users
npm rebuild

# Bun users - ensure native dependencies are supported
bun upgrade
```

## Contributing 🤝
See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and guidelines.

## License 📄
MIT © [AdametherzLab](https://github.com/AdametherzLab)