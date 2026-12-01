#!/usr/bin/env node
'use strict';

// 战图 · 引擎服务启动入口
//
// 启动后第一行 stdout 输出 ENGINE_READY {"port":NNNN}，
// 供 Spring Boot 侧握手发现随机端口。其余日志一律走 stderr，
// 避免污染握手协议。

process.stderr.write('[engine-service] 启动中…\n');

require('../src/main.js').start();

process.stderr.write('[engine-service] 已就绪，等待 RPC\n');
