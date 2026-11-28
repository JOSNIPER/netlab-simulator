# NetLab 数通实验室

纯前端的网络设备模拟实验平台，界面对齐 H3C Cloud Lab（HCL）的工作台习惯，命令语法对齐华三 Comware 与华为 VRP。设备命令行、二层转发、三层路由、防火墙域间策略、无线关联和 DHCP 全部由浏览器内的引擎计算，不需要 VirtualBox、不需要真实网卡，打开页面就能做实验。

> 非新华三 / 华为官方产品，是个人学习工具。文中设备、接口、报文均为模拟对象。

![工作台](docs/screenshots/workbench.png)

## 功能

- **自由工作台**：左侧白底设备栏拖型号进画布，框选 / 多选 / 整体拖动 / `Delete` 批删，空格或中键平移，滚轮缩放，复制粘贴带内部连线。
- **独立浮动终端**：每台设备一个窗口，可多开、拖动、级联，不做聚合终端；Tab 补全、`?` 帮助、历史翻阅、Comware 风格行编辑热键齐全。
- **完整命令面**：用户视图到接口 / VLAN / OSPF / ACL / 安全域 / 域间策略 / 无线模板 / DHCP 地址池各层视图，含华三与华为的语法差异提示。
- **配置联动**：接口 IP、`shutdown`、VLAN 划分、静态路由、OSPF 邻居、ACL、NAT、安全域策略、AP 上线都会实时影响画布上的连线状态与端到端连通性，`ping` 通时对应链路闪烁。
- **模拟抓包**：右键连线开始抓包，终端执行 `ping` 或 `ipconfig dhcp` 后记录 ARP / ICMP / DHCP 报文，点开看 Wireshark 式分层字段树，导出标准 pcap 可用本机 Wireshark 打开。
- **图形绘制**：文本 / 矩形 / 椭圆注释，点画布放置、直接内联输入、双击再编辑；相机按钮导出工作区 PNG。
- **闯关实验**：六关从命令行入门到 OSPF，带任务步骤、命令引导与自动校验；另有空白、单臂路由、小型园区网三个示例拓扑。
- **设置**：网格 / 接口名 / 设备名显示，终端字号、配色、日志保留行数，启动恢复上次画布，关闭前保存提醒。
- **内置帮助**：分级章节帮助窗口，左目录树与搜索、右正文、前进后退，内容覆盖命令、设备、抓包、快捷键与已知边界。

## 快速开始

```bash
npm install
npm run dev          # 默认 http://localhost:5199
npm test             # 引擎单元测试（vitest）
npm run build        # 类型检查 + 生产构建，产物在 dist/
```

局域网访问可加 `--host 0.0.0.0`，但校园网普遍开启终端隔离，同网段其他机器通常连不上。

## 桌面版

```bash
npm run dist:win     # electron-builder 打 Windows 便携版，产物在 release/
```

便携版双击即用、无需安装；未做代码签名，首次运行可能出现 SmartScreen 提示，选「更多信息 → 仍要运行」。

![桌面端](docs/screenshots/desktop.png)

## 部署

仓库内已有 `wrangler.jsonc`，`assets` 指向 `dist/`，按 SPA 方式处理路由。

Cloudflare Pages 控制台方式：

1. 连接本仓库，框架预设选 Vite。
2. 构建命令 `npm run build`，输出目录 `dist`。
3. Node 版本选 20 或以上。

命令行方式：

```bash
npm run build
npx wrangler pages deploy dist
```

## 目录结构

```
src/
  engine/          模拟引擎：拓扑、二层、三层、设备命令、抓包
  components/hcl/  工作台 UI：画布、终端、面板、菜单、设置、帮助
electron/          桌面壳（main.cjs / preload.cjs）
docs/              设计文档与截图
build/             图标与打包资源
```

## 帮助窗口

![帮助](docs/screenshots/help.png)

## 已知边界

- 协议面：STP、RIP、BGP、链路聚合等未建模；`display interface` 只有 brief 摘要。
- 抓包面：报文由引擎模拟生成，不是真实网卡流量，`tracert` 不进抓包表。
- 设备面：不支持 DIY 设备与 Serial / POS / E1 / ATM 接口自动连线；注释暂不支持拖拽改尺寸。
- 公网托管、多人协同尚未做。
