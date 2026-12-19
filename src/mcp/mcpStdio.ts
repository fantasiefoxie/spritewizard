import { handleMcpJsonRpcRequest, type JsonRpcResponse } from './mcpServer';

/**
 * Starts a stdio MCP JSON-RPC 2.0 transport loop supporting both
 * Content-Length framed messages (LSP style) and newline-delimited JSON lines.
 */
export function startMcpStdioServer(): void {
  let buffer = Buffer.alloc(0);

  const writeResponse = (res: JsonRpcResponse, framed: boolean) => {
    const json = JSON.stringify(res);
    if (framed) {
      const payload = Buffer.from(json, 'utf8');
      const header = `Content-Length: ${payload.byteLength}\r\n\r\n`;
      process.stdout.write(header);
      process.stdout.write(payload);
    } else {
      process.stdout.write(json + '\n');
    }
  };

  const dispatchMessage = async (rawText: string, framed: boolean) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const response = await handleMcpJsonRpcRequest(parsed);
      if (response) {
        writeResponse(response, framed);
      }
    } catch {
      writeResponse(
        {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error: malformed JSON-RPC payload.' },
        },
        framed
      );
    }
  };

  const drainBuffer = () => {
    while (buffer.length > 0) {
      const asUtf8 = buffer.toString('utf8');
      if (/^Content-Length:/i.test(asUtf8)) {
        const headerEnd = buffer.indexOf('\r\n\r\n');
        const altEnd = buffer.indexOf('\n\n');
        const splitIdx =
          headerEnd !== -1 && (altEnd === -1 || headerEnd < altEnd) ? headerEnd : altEnd;
        const sepLen = splitIdx === headerEnd && headerEnd !== -1 ? 4 : 2;
        if (splitIdx === -1) break;

        const headerText = buffer.subarray(0, splitIdx).toString('utf8');
        const lenMatch = headerText.match(/Content-Length:\s*(\d+)/i);
        if (!lenMatch) {
          buffer = buffer.subarray(splitIdx + sepLen);
          continue;
        }
        const contentLen = parseInt(lenMatch[1], 10);
        const totalNeeded = splitIdx + sepLen + contentLen;
        if (buffer.length < totalNeeded) break;

        const body = buffer.subarray(splitIdx + sepLen, totalNeeded).toString('utf8');
        buffer = buffer.subarray(totalNeeded);
        void dispatchMessage(body, true);
      } else {
        const nlIdx = buffer.indexOf('\n');
        if (nlIdx === -1) break;
        const line = buffer.subarray(0, nlIdx).toString('utf8');
        buffer = buffer.subarray(nlIdx + 1);
        void dispatchMessage(line, false);
      }
    }
  };

  process.stdin.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    drainBuffer();
  });

  process.stdin.resume();
}

const isDirectEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('mcpStdio.ts');

if (isDirectEntry) {
  startMcpStdioServer();
}
