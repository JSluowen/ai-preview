import { IconArrowLeft, IconArrowRight, IconRefresh, IconStop, IconTerminal } from '@douyinfe/semi-icons';
import { Button, Input, Space, Tag, Toast, Typography } from '@douyinfe/semi-ui';
import { useEffect, useMemo, useRef, useState } from 'react';

type ConsoleEntry = {
  id: string;
  level: 'log' | 'error';
  content: string;
};

const WS_URL = 'ws://localhost:3001/ws';

function normalizeUrl(raw: string): string {
  const value = raw.trim();
  if (!value) {
    return '';
  }

  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return new URL(withProtocol).toString();
}

export default function App() {
  const [history, setHistory] = useState<string[]>(['https://example.com']);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [addressInput, setAddressInput] = useState('https://example.com');
  const [pickMode, setPickMode] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([]);
  const [terminalCommand, setTerminalCommand] = useState('');
  const [wsState, setWsState] = useState<'CONNECTING' | 'OPEN' | 'CLOSED'>('CONNECTING');

  const addressRef = useRef<HTMLInputElement>(null);
  const currentUrl = useMemo(() => history[historyIndex] ?? 'about:blank', [history, historyIndex]);

  useEffect(() => {
    const ws = new WebSocket(WS_URL);
    ws.onopen = () => setWsState('OPEN');
    ws.onclose = () => setWsState('CLOSED');
    ws.onerror = () => setWsState('CLOSED');
    ws.onmessage = (event) => {
      setConsoleEntries((prev) => [
        ...prev,
        { id: crypto.randomUUID(), level: 'log', content: `[ws] ${event.data as string}` }
      ]);
    };
    return () => ws.close();
  }, []);

  useEffect(() => {
    const onKeydown = (event: KeyboardEvent) => {
      const isFocusAddress = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l';
      if (isFocusAddress) {
        event.preventDefault();
        addressRef.current?.focus();
        return;
      }

      if (event.key === 'Escape') {
        setPickMode(false);
      }
    };

    window.addEventListener('keydown', onKeydown);
    return () => window.removeEventListener('keydown', onKeydown);
  }, []);

  const navigate = () => {
    try {
      const url = normalizeUrl(addressInput);
      if (!url) {
        return;
      }

      setHistory((prev) => {
        const nextHistory = prev.slice(0, historyIndex + 1);
        nextHistory.push(url);
        return nextHistory;
      });
      setHistoryIndex((prev) => prev + 1);
    } catch {
      Toast.error('地址无效，请检查输入');
    }
  };

  const runConsole = () => {
    const command = terminalCommand.trim();
    if (!command) {
      return;
    }

    try {
      // 本地执行仅用于前端骨架验证，后续将替换为服务端 Runtime 执行。
      // eslint-disable-next-line no-new-func
      const result = new Function(`return (${command})`)();
      setConsoleEntries((prev) => [
        ...prev,
        { id: crypto.randomUUID(), level: 'log', content: `> ${command}` },
        { id: crypto.randomUUID(), level: 'log', content: String(result) }
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      setConsoleEntries((prev) => [
        ...prev,
        { id: crypto.randomUUID(), level: 'log', content: `> ${command}` },
        { id: crypto.randomUUID(), level: 'error', content: message }
      ]);
    }

    setTerminalCommand('');
  };

  return (
    <div className="app-shell flex flex-col">
      <header className="h-14 border-b border-slate-200 bg-white px-3 flex items-center justify-between">
        <Space>
          <Button icon={<IconArrowLeft />} disabled={historyIndex <= 0} onClick={() => setHistoryIndex((prev) => prev - 1)} />
          <Button
            icon={<IconArrowRight />}
            disabled={historyIndex >= history.length - 1}
            onClick={() => setHistoryIndex((prev) => prev + 1)}
          />
          <Button icon={<IconRefresh />} onClick={() => setAddressInput(currentUrl)} />
          <Button icon={<IconStop />} onClick={() => setAddressInput('about:blank')} />
          <Input
            ref={addressRef}
            value={addressInput}
            onChange={(value) => setAddressInput(value)}
            onEnterPress={navigate}
            placeholder="输入 URL 后回车"
            style={{ width: 460 }}
          />
          <Button type={pickMode ? 'primary' : 'tertiary'} onClick={() => setPickMode((prev) => !prev)}>
            页面元素点选
          </Button>
          <Button icon={<IconTerminal />} onClick={() => setTerminalOpen((prev) => !prev)}>
            浏览器终端
          </Button>
        </Space>
        <Tag color={wsState === 'OPEN' ? 'green' : wsState === 'CONNECTING' ? 'yellow' : 'red'}>
          {wsState === 'OPEN' ? 'WS 已连接' : wsState === 'CONNECTING' ? 'WS 连接中' : 'WS 已断开'}
        </Tag>
      </header>

      <main className="flex-1 p-3 overflow-hidden">
        <section className="h-full rounded-md border border-slate-200 bg-white overflow-hidden">
          <iframe title="browser-viewport" src={currentUrl} className="w-full h-full border-0" />
        </section>
      </main>

      {terminalOpen ? (
        <section className="h-56 border-t border-slate-200 bg-white px-3 py-2 flex flex-col gap-2">
          <Typography.Text strong>Browser Terminal</Typography.Text>
          <div className="flex-1 rounded border border-slate-200 p-2 overflow-auto bg-slate-50">
            {consoleEntries.length === 0 ? (
              <Typography.Text type="tertiary">暂无输出</Typography.Text>
            ) : (
              consoleEntries.map((entry) => (
                <div key={entry.id} style={{ color: entry.level === 'error' ? '#cf1322' : '#111827' }}>
                  {entry.content}
                </div>
              ))
            )}
          </div>
          <div className="flex gap-2">
            <input
              className="terminal-input"
              value={terminalCommand}
              onChange={(event) => setTerminalCommand(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  runConsole();
                }
              }}
              placeholder="输入 JS 表达式，例如 1 + 2"
            />
            <Button onClick={runConsole}>执行</Button>
            <Button onClick={() => setConsoleEntries([])}>清屏</Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
