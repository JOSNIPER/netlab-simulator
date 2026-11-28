/* 帮助窗口章节内容：结构与飞书《NetLab 数通实验室使用手册》一致，事实同步到当前实现。 */

export type HelpBlock =
  | { t: 'p'; text: string }
  | { t: 'h'; text: string }
  | { t: 'ul'; items: string[] }
  | { t: 'ol'; items: string[] }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'links'; items: { id: string; label: string }[] };

export interface HelpChapter {
  id: string;
  title: string;
  children?: HelpChapter[];
  blocks: HelpBlock[];
}

const links = (...ids: string[]): HelpBlock => ({
  t: 'links',
  items: ids.map((id) => ({ id, label: '' })),
});

export const HELP_CHAPTERS: HelpChapter[] = [
  {
    id: 'welcome',
    title: '欢迎',
    blocks: [
      { t: 'p', text: 'NetLab 是纯前端数通模拟器：设备命令行、二层转发、三层路由、防火墙域间策略、无线关联与 DHCP 全部由浏览器内引擎计算，不依赖真实虚拟机与网卡。命令语法对齐华三 Comware 与华为 VRP，操作习惯对齐 HCL；文中所有接口、报文均为模拟对象。' },
      { t: 'p', text: '本帮助对应网页预览最新版（含模拟抓包、画布内联注释与设置面板）。非新华三 / 华为官方产品，仅作学习工具。' },
      { t: 'table', head: ['形态', '入口', '说明'], rows: [
        ['浏览器本地预览', 'npm run dev（默认端口 5199）', '功能最全的最新版本；可加 --host 0.0.0.0 监听局域网，但校园网存在终端隔离，同网段他人通常无法直连'],
        ['Windows 便携版', 'release 目录 NetLab-0.1.0-x64-portable.exe', '双击即用、无需安装；为 2026-11-27 构建，含抓包、注释、框选多选；设置面板与画布内联注释等新功能在网页预览版'],
      ] },
      links('ui', 'keys', 'devices', 'commands', 'capture', 'save', 'labs', 'limits'),
    ],
  },
  {
    id: 'ui',
    title: '界面介绍',
    blocks: [
      { t: 'p', text: 'NetLab 主界面分为七个区域：标题栏、顶部工具栏、左侧设备栏、中间工作区（画布）、右侧拓扑信息区（dock）、底部状态栏，以及独立浮动的命令行终端窗口。' },
      links('toolbar', 'canvas', 'devlist', 'dock', 'statusbar', 'settings'),
    ],
    children: [
      {
        id: 'toolbar',
        title: '工具栏介绍',
        blocks: [
          { t: 'ul', items: [
            '工程：新建 / 打开 / 保存（导出 JSON），对应 Ctrl+N / Ctrl+O / Ctrl+S。',
            '撤销 / 重做：快照式，上限 60 步。',
            '视图：放大 / 缩小 / 适应画布；网格、接口名、设备名三个显示开关；框选与平移模式切换。',
            '运行：全部启动（绿色图标）/ 全部停止（蓝色图标）。',
            '示例拓扑预设：空白画布、单臂路由模板、小型园区网骨架。',
            '图形绘制：文本 / 矩形 / 椭圆注释按钮；相机按钮导出工作区截图 PNG。',
            '鼠标悬停任意按钮立即显示名称提示，无需等待。',
            '闯关模式另有重置本关与命令对照表按钮。',
          ] },
        ],
      },
      {
        id: 'canvas',
        title: '工作区',
        blocks: [
          { t: 'table', head: ['操作', '方式'], rows: [
            ['添加设备', '侧栏拖拽单台；单击型号连续添加，右键或 Esc 退出'],
            ['连线', '右键设备选连线（或工具栏连线模式），依次在弹出端口选择器中点选两端接口；无线终端与 AP 之间无需连线，按射频范围自动关联'],
            ['打开终端', '双击设备，或右键选启动命令行终端'],
            ['设备右键菜单', '启动/停止、启动命令行终端、配置、连线、重命名、删除；无线终端另含抓包无线关联'],
            ['连线右键菜单', '开始抓包/停止抓包、删除连线'],
            ['选择与多选', '空白处左键拖拽框选（实时选框）；Ctrl 或 Shift 加选；Ctrl+单击切换单台选中；选中组可整体拖动'],
            ['删除', 'Delete 删除选中的设备、连线或注释'],
            ['平移', '按住空格+左键拖拽、中键拖拽，或工具栏手形按钮切换平移模式'],
            ['缩放', '滚轮以光标为中心缩放（0.35–2.5 倍），工具栏放大/缩小/适应画布'],
            ['注释', '工具栏文本/矩形/椭圆按钮进入放置模式，点击画布放置；文本放置后直接在画布输入（Enter 或点别处确认、Esc 取消），双击再编辑；拖动移动，Delete 删除；随工程 JSON 保存'],
            ['显示控制', '工具栏开关网格、接口名、设备名（HCL 显示控制习惯）'],
            ['工作区截图', '相机按钮导出当前画布 PNG（含连线、设备框、名称与注释）'],
          ] },
        ],
      },
      {
        id: 'devlist',
        title: '设备列表区',
        blocks: [
          { t: 'ul', items: [
            '路由器、交换机、防火墙、无线、终端五类，白底展开列表或收缩类别栏两种形态；底部“收缩侧栏”切换。',
            '拖拽型号到画布添加一台；单击型号进入连续添加模式（左键放置，右键 / Esc 退出）。',
            '收缩形态下点类别图标弹出该类型号列表。',
            '型号与接口能力见“设备型号与接口约定”章节。',
          ] },
        ],
      },
      {
        id: 'dock',
        title: '拓扑信息区',
        blocks: [
          { t: 'ul', items: [
            '自由工作台为状态、设备透视、抓包三个页签；闯关实验为任务、设备透视、抓包。',
            '状态页签：接口状态表（UP/DOWN）与拓扑汇总（设备 / 连线 / 运行清单）。',
            '设备透视：单击画布设备后查看 / 修改 IP、开关端口、看路由表 / VLAN / OSPF / ACL。',
            '抓包页签：模拟报文表与分层字段树，见“模拟抓包与 pcap 导出”。',
            '终端为独立浮动窗口：每台设备一个，可多开、拖动、级联，不做聚合终端。',
          ] },
        ],
      },
      {
        id: 'statusbar',
        title: '状态栏说明',
        blocks: [
          { t: 'ul', items: [
            '左侧：设备数、连线数、运行数；有未导出改动时追加“有未导出改动”提醒。',
            '右侧：产品定位声明（非官方模拟环境）。',
            '工具栏右端显示当前画布缩放百分比。',
          ] },
        ],
      },
      {
        id: 'settings',
        title: '设置说明',
        blocks: [
          { t: 'p', text: '标题栏齿轮按钮打开设置对话框，选项参考 eNSP / HCL 的界面、CLI 与字体设置页签：' },
          { t: 'ul', items: [
            '界面显示：显示网格、显示接口名、显示设备名。',
            '终端字号：12 / 12.5（默认）/ 14 / 16。',
            '终端配色：黑底灰字（默认）/ 黑底绿字 / 白底黑字。',
            '日志保留行数：200 / 500（默认）/ 1000 / 不限，超出丢弃最早输出。',
            '启动时恢复上次画布：关闭后每次空白启动且不自动留存画布，下次启动生效。',
            '关闭前提醒保存未保存改动。',
          ] },
          { t: 'p', text: '设置保存在本机浏览器 / 桌面壳本地存储，除“恢复上次画布”外即时生效。标题栏 logo：桌面端仅窗口标题一处，网页端保留页内 logo。' },
        ],
      },
    ],
  },
  {
    id: 'keys',
    title: '快捷键',
    blocks: [
      { t: 'p', text: '画布快捷键作用于工作台全局；终端编辑热键只在终端输入行内生效。输入框聚焦时画布快捷键不生效，避免与打字冲突。' },
      links('canvaskeys', 'termkeys'),
    ],
    children: [
      {
        id: 'canvaskeys',
        title: '画布快捷键',
        blocks: [
          { t: 'table', head: ['按键', '作用'], rows: [
            ['Ctrl+A', '全选设备与注释'],
            ['Ctrl+C / Ctrl+X / Ctrl+V', '复制 / 剪切 / 粘贴选中组（含组内连线，粘贴自动改名并偏移）'],
            ['Ctrl+S / Ctrl+O / Ctrl+N', '保存工程 JSON / 打开工程 / 新建工程'],
            ['Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y', '撤销 / 重做（快照式，上限 60 步）'],
            ['Delete', '删除选中对象'],
            ['Esc', '清空选区、退出连线/放置/连续添加等当前模式'],
          ] },
        ],
      },
      {
        id: 'termkeys',
        title: '终端编辑热键',
        blocks: [
          { t: 'p', text: '与 Comware 命令行编辑习惯一致，终端内输入 display hotkey 可随时查看本表。' },
          { t: 'table', head: ['按键', '作用', '按键', '作用'], rows: [
            ['Ctrl+A / Ctrl+E', '光标到行首 / 行尾', 'Ctrl+B / Ctrl+F', '光标左移 / 右移一字符'],
            ['Ctrl+H / Ctrl+D', '删光标左一字符 / 删光标处字符', 'Ctrl+W', '删光标左一个词'],
            ['Ctrl+X / Ctrl+Y', '删行首到光标 / 删光标到行尾', 'Ctrl+P / Ctrl+N', '历史上一条 / 下一条（同 ↑↓）'],
            ['Ctrl+R', '重显当前行', 'Ctrl+C', '清空当前行；自动配置播报中打断'],
            ['Ctrl+Z', '回用户视图', 'Ctrl+D', '自动配置播报中打断'],
            ['Esc+B / Esc+D', '光标回退一个词 / 删到词尾', 'Tab / ?', '补全当前词 / 列出候选与帮助'],
          ] },
          { t: 'p', text: '其他终端习惯：↑↓ 翻历史（保留 50 条），display history-command 查看历史；clear 或 cls 清屏；save 保存配置并清除未保存标记；日志区文本可选中复制，选中时点击日志不会抢走输入焦点。' },
        ],
      },
    ],
  },
  {
    id: 'devices',
    title: '设备型号与接口约定',
    blocks: [
      { t: 'table', head: ['类别', '型号', '接口', '角色与能力'], rows: [
        ['路由器', 'MSR36-20 / MSR26-00', '4 GE / 2 GE', '物理口与子接口配 IP、静态路由、OSPF、ACL、NAT、DHCP 服务器；不支持二层 VLAN 表与 port 命令'],
        ['二层交换机', 'S5820 / S5130', '6 GE / 8 GE', 'VLAN、Access/Trunk；不支持接口 IP、Vlanif、静态路由、OSPF'],
        ['三层交换机', 'S6850', '6 GE', '二层能力加 Vlanif 网关、物理口切路由模式、静态路由、OSPF、DHCP 服务器'],
        ['防火墙', 'F1060 / F1090', '8 GE / 12 GE', '安全域（Trust/Untrust/DMZ）与域间策略，域间默认拒绝、有状态回程；子接口、NAT、ACL、DHCP 服务器'],
        ['无线控制器', 'WX3024H / WX3520H', '24 GE / 8 GE', '集中管理 Fit AP：服务模板、AP 登记、射频开关；预置 Vlanif1；DHCP 服务器'],
        ['Fit AP', 'WA4320i-ACN / WA5320', '1 GE 上行 + Radio 1', '本地拒绝配置命令，仅 display 查看；配置在 AC 下发'],
        ['有线终端', 'PC / Client / Server', 'Eth0', 'ipconfig / ping / tracert / arp -a'],
        ['无线终端', 'Phone', 'Wlan0', 'ssid 关联、静态或 DHCP 地址；与 AP 之间为无线虚拟链路，按射频范围自动建立'],
      ] },
      { t: 'p', text: '接口编号约定：路由器与防火墙物理口从 GE0/0/0 起，交换机与 AC 从 GE0/0/1 起；子接口形如 GE0/0/0.10，Vlanif 形如 Vlanif10。命令行支持简写与前缀匹配（如 dis ip int b、int g0/0/1），接口名大小写与空格不敏感。' },
    ],
  },
  {
    id: 'commands',
    title: '网络设备命令参考',
    blocks: [
      { t: 'p', text: '以下命令按视图组织。视图层级：用户视图 <设备名> → system-view 进系统视图 [设备名] → interface / vlan / ospf / acl / security-zone / wlan / dhcp 等进子视图；quit 逐级返回，return 或 Ctrl+Z 直接回用户视图。' },
      links('cmd-common', 'cmd-sys', 'cmd-if', 'cmd-vlan', 'cmd-fw', 'cmd-wlan', 'cmd-dhcp', 'cmd-display', 'cmd-vendor'),
    ],
    children: [
      {
        id: 'cmd-common',
        title: '全视图通用命令',
        blocks: [
          { t: 'table', head: ['命令', '作用与说明'], rows: [
            ['quit / return', '返回上一级视图 / 直接回用户视图'],
            ['display …', '查看类命令，见 display 子命令表；任意视图可用'],
            ['ping <ip> / tracert <ip>', '连通性测试 / 路径追踪；ping 成功时画布对应连线闪烁'],
            ['save', '保存当前配置（模拟写存储），同时清除工程未保存标记'],
            ['clear / cls', '清屏'],
          ] },
        ],
      },
      {
        id: 'cmd-sys',
        title: '用户视图与系统视图',
        blocks: [
          { t: 'table', head: ['命令', '适用设备', '作用'], rows: [
            ['system-view', '全部网络设备', '用户视图进入系统视图'],
            ['sysname <name>', '全部网络设备', '改主机名，画布设备名同步'],
            ['interface <name>', '全部网络设备', '进入接口视图；Vlanif 与子接口不存在时自动创建'],
            ['vlan <id> / vlan batch <ids> / undo vlan <ids>', '除路由器外', '创建并进入 VLAN / 批量创建 / 删除（VLAN 1 不可删）'],
            ['ip route-static <dst> <mask|prefix> <nh> [preference <n>]', '除二层交换机外', '静态路由，默认优先级 60，范围 1–255；undo ip route-static 按目的/掩码/下一跳匹配删除'],
            ['ospf [pid] [router-id <ip>] / undo ospf', '除二层交换机外', '启动并进入 OSPF 进程 / 删除进程'],
            ['acl [number] <2000-2999>', '全部网络设备', '创建并进入基本 ACL，缺省 2000'],
            ['security-zone name <zone>', '防火墙', '进入安全域视图，预置 Trust/Untrust/DMZ，可自建'],
            ['security-policy ip', '防火墙', '进入域间策略视图'],
            ['wlan service-template <id> / wlan ap <name> model <model> / wlan auto-ap enable', 'AC', '服务模板 / AP 登记 / 允许 AP 自动上线；undo 形式删除'],
            ['dhcp enable / undo dhcp / dhcp server ip-pool <name>', '路由器、三层交换机、AC', 'DHCP 服务器开关 / 进入地址池视图'],
          ] },
        ],
      },
      {
        id: 'cmd-if',
        title: '接口视图',
        blocks: [
          { t: 'table', head: ['命令', '适用接口', '作用与限制'], rows: [
            ['ip address <ip> <mask|prefix> / undo ip address', '路由口、子接口、Vlanif', '配 IP；二层交换机物理口拒绝；三层交换机物理口需先切路由模式'],
            ['shutdown / undo shutdown', '全部接口', '关闭 / 开启接口，连线状态随之变灰/变绿'],
            ['description <text>', '全部接口', '接口描述'],
            ['port link-mode route（华三）/ undo portswitch（华为）', '三层交换机物理口', '二层交换口切三层路由口'],
            ['port link-type access / trunk', '除路由器外', '端口模式；切 trunk 自动放行 VLAN 1'],
            ['port access vlan <id>（华三）/ port default vlan <id>（华为）', '除路由器外', 'Access 口划 VLAN；跨厂商语法会报错并提示正确写法'],
            ['port trunk permit vlan <ids|all>（华三）/ port trunk allow-pass vlan <ids|all>（华为）', 'Trunk 口', '放行 VLAN 列表，需先 port link-type trunk'],
            ['port trunk pvid vlan <id>', 'Trunk 口', '改 native VLAN'],
            ['vlan-type dot1q vid <id>（华三）/ dot1q termination vid <id>（华为）', '路由器、防火墙子接口', '单臂路由子接口终结 VLAN 标签'],
            ['nat outbound <acl>', '路由口、子接口', 'Easy IP 出方向转换，引用基本 ACL'],
            ['display this', '接口视图', '查看当前接口配置段'],
          ] },
        ],
      },
      {
        id: 'cmd-vlan',
        title: 'VLAN、OSPF、ACL 视图',
        blocks: [
          { t: 'table', head: ['命令', '作用'], rows: [
            ['name <vlan-name>（VLAN 视图）', 'VLAN 命名'],
            ['port <interface>（VLAN 视图）', '华三快捷写法：把接口以 Access 方式加入当前 VLAN'],
            ['area <id>（OSPF 视图）', '进入区域视图，支持 0 或 0.0.0.0 写法'],
            ['network <ip> <wildcard> / undo network <ip> <wildcard>（区域视图）', '反掩码宣告 / 撤销宣告；邻居与路由由引擎实时计算'],
            ['rule [id] permit|deny source <ip|any> [wildcard]（ACL 视图）', '添加规则；不写 id 按步长 5 自动编号'],
          ] },
        ],
      },
      {
        id: 'cmd-fw',
        title: '防火墙安全域与域间策略',
        blocks: [
          { t: 'table', head: ['命令', '作用'], rows: [
            ['import interface <name> / undo import interface <name>（安全域视图）', '物理接口划入 / 移出当前域；同一接口只属一个域'],
            ['rule name <name> / undo rule name <name>（策略视图）', '创建并进入规则 / 删除规则；新规则缺省 deny'],
            ['source-zone <zone> / destination-zone <zone>（规则视图）', '匹配源域 / 目的域'],
            ['source-ip <ip> <mask|any> / destination-ip <ip> <mask|any>（规则视图）', '匹配源 / 目的地址，any 表示不限'],
            ['action pass / action deny（规则视图）', '放行 / 拒绝；域间默认拒绝，放行后回程流量有状态自动允许'],
          ] },
        ],
      },
      {
        id: 'cmd-wlan',
        title: '无线视图（AC 上配置）',
        blocks: [
          { t: 'table', head: ['命令', '作用'], rows: [
            ['ssid <name>（服务模板视图）', '设置模板 SSID'],
            ['service-template enable / undo service-template enable（服务模板视图）', '启用 / 停用模板'],
            ['serial-id <id>（AP 视图）', '登记 AP 序列号；在 AP 本机 display device manuinfo 可查'],
            ['radio <n>（AP 视图）', '进入射频视图'],
            ['radio enable / undo radio enable（射频视图）', '启用 / 关闭射频'],
            ['service-template <id>（射频视图）', '射频绑定服务模板；绑定并启用后 AP 上线、广播 SSID'],
          ] },
        ],
      },
      {
        id: 'cmd-dhcp',
        title: 'DHCP 地址池视图',
        blocks: [
          { t: 'table', head: ['命令', '作用'], rows: [
            ['network <ip> mask <mask|prefix>', '地址池网段'],
            ['gateway-list <ip>', '下发给客户端的网关'],
          ] },
          { t: 'p', text: '客户端在同广播域执行 ipconfig dhcp 后从网段 .10 起分配租约；display dhcp 查看服务器与池状态。' },
        ],
      },
      {
        id: 'cmd-display',
        title: 'display 子命令',
        blocks: [
          { t: 'table', head: ['子命令', '输出内容'], rows: [
            ['display version', '软件版本、型号、模拟 CPU/内存/Flash'],
            ['display clock', '当前系统时间（UTC+8）'],
            ['display hotkey', '命令行编辑热键表'],
            ['display history-command', '本终端历史命令'],
            ['display acl [编号]', 'ACL 规则列表（Comware 显示格式，step 5）'],
            ['display nat', '各接口 nat outbound 绑定'],
            ['display current-configuration', '当前全部配置段'],
            ['display this', '当前视图配置段（接口视图为接口段）'],
            ['display vlan', 'VLAN 表与成员端口'],
            ['display mac-address', 'MAC 表（MAC/VLAN/端口/类型）'],
            ['display arp', 'ARP 表'],
            ['display ospf peer', 'OSPF 邻居状态'],
            ['display ip interface brief', '接口 IP 与物理/协议状态摘要'],
            ['display ip routing-table', '路由表（直连/静态/OSPF，含优先级与开销）'],
            ['display interface', '等同接口 brief 摘要表'],
            ['display security-zone / security-policy', '安全域接口划分 / 域间规则列表'],
            ['display wlan ap / service-template / client', 'AP 上线与射频表 / 模板列表 / 无线客户端关联与租约'],
            ['display dhcp', 'DHCP 服务器开关与地址池'],
            ['display device [manuinfo]', '设备名、型号、序列号（AP 登记用）'],
          ] },
        ],
      },
      {
        id: 'cmd-vendor',
        title: '厂商语法差异与切换',
        blocks: [
          { t: 'table', head: ['功能', '华三 Comware', '华为 VRP'], rows: [
            ['Access 口划 VLAN', 'port access vlan <id>', 'port default vlan <id>'],
            ['Trunk 放行 VLAN', 'port trunk permit vlan <ids>', 'port trunk allow-pass vlan <ids>'],
            ['子接口封装', 'vlan-type dot1q vid <id>', 'dot1q termination vid <id>'],
            ['三层口切换', 'port link-mode route', 'undo portswitch'],
          ] },
          { t: 'p', text: '自由工作台固定使用华三 Comware 语法；闯关实验模式顶部可切换华为 VRP / 华三 Comware。敲入另一厂商的写法会报错并提示当前模式的正确命令。' },
        ],
      },
    ],
  },
  {
    id: 'termcli',
    title: '终端类设备命令',
    blocks: [
      { t: 'p', text: 'PC / Client / Server、Phone 与 Fit AP 不使用 Comware 视图体系，命令如下：' },
      { t: 'table', head: ['命令', '适用', '作用'], rows: [
        ['ipconfig', 'PC、无线终端', '查看 IP/掩码/网关；无线终端另显示 SSID、关联状态、地址模式'],
        ['ipconfig <ip> <mask|prefix> [gateway]', 'PC、无线终端', '静态配置地址；无线终端执行后退出 DHCP 模式'],
        ['ipconfig dhcp', '无线终端', '切换 DHCP 自动获取'],
        ['ssid <name>', '无线终端', '设置要关联的 SSID，自动关联射频范围内广播该 SSID 的 AP'],
        ['ping <ip> / tracert <ip>', 'PC、无线终端、AP', '连通性测试 / 路径追踪'],
        ['arp -a', 'PC', '查看 ARP 缓存'],
        ['display wlan ap / display device manuinfo / display ip interface brief', 'Fit AP', '本机上线与射频状态 / 序列号 / 上行口状态'],
        ['help / ? / clear / cls', 'PC、无线终端', '帮助 / 清屏'],
      ] },
      { t: 'p', text: 'Fit AP 本地输入任何配置命令都会被拒绝并提示到 AC 配置；停止状态的设备拒绝所有命令并提示先启动。' },
    ],
  },
  {
    id: 'capture',
    title: '模拟抓包与 pcap 导出',
    blocks: [
      { t: 'ol', items: [
        '右键连线选开始抓包（无线终端右键选抓包无线关联），右侧 dock 自动切到抓包页签，顶部出现抓包接口标签。',
        '在终端执行 ping 或 ipconfig dhcp，报文表按 No / Time / Source / Destination / Protocol / Info 实时记录：首包 ARP 请求与应答、ICMP echo 请求与应答，或 DHCP Discover/Offer/Request/ACK 四包。',
        '点击报文行，下方展开 Frame、Ethernet II、IPv4 或 ARP、ICMP 或 UDP/DHCP 分层字段树。',
        '导出 pcap 按钮下载 netlab-capture.pcap，为标准 pcap 格式（Ethernet 链路类型），可用本机 Wireshark 直接打开；抓包接口标签点 × 停止，清空按钮重置序号与报文。',
      ] },
      { t: 'p', text: '边界：纯前端没有真实网卡，报文由引擎模拟生成并在面板与字段树中明确标注；tracert 只输出文本行，不进入抓包表。' },
    ],
  },
  {
    id: 'save',
    title: '保存、导出与工程文件',
    blocks: [
      { t: 'ul', items: [
        '工程 JSON：工具栏保存按钮或 Ctrl+S 导出（含设备、配置、连线、注释）；打开按钮或 Ctrl+O 导入；新建按钮或 Ctrl+N 清空重来。',
        '自动留存：拓扑、闯关进度、侧栏形态存于浏览器 localStorage，刷新不丢；有未保存改动时关闭页面或桌面窗口会弹出保存提醒（可在设置中关闭）。',
        '终端 save：模拟设备写存储，并清除工程未保存标记。',
        '工作区截图：相机按钮导出 PNG；抓包导出 pcap 见“模拟抓包与 pcap 导出”。',
      ] },
    ],
  },
  {
    id: 'labs',
    title: '闯关实验与示例拓扑',
    blocks: [
      { t: 'table', head: ['关卡', '标题', '训练点'], rows: [
        ['1', '初识命令行与直连互通', '视图切换、接口 IP、shutdown/undo、PC 配址与 ping'],
        ['2', 'VLAN 隔离与跨交换机 Trunk', 'Access/Trunk、VLAN 放行列表、隔离验证'],
        ['3', '三层交换机 VLANIF 跨网段互通', 'Vlanif 网关、终端网关指向'],
        ['4', '静态路由与回程路由排错', '静态路由配置、路由表阅读、回程缺失排错'],
        ['5', '双链路浮动静态路由主备备份', 'preference 优先级、主备切换验证'],
        ['6', 'OSPF 单区域动态路由互联', '进程与区域、反掩码宣告、邻居查看'],
      ] },
      { t: 'p', text: '自由工作台示例拓扑预设：空白画布、单臂路由模板、小型园区网骨架。闯关模式每关带任务步骤与自动检查，工具栏可重置本关、打开命令对照表。' },
    ],
  },
  {
    id: 'limits',
    title: '已知边界与不支持项',
    blocks: [
      { t: 'ul', items: [
        '协议面：STP、RIP、BGP、链路聚合等未建模，输入会报不认；display interface 仅 brief 摘要，无详细计数器。',
        '设备面：不支持 DIY 设备与 Serial/POS/E1/ATM 接口自动连线；注释暂不支持拖拽改大小。',
        '抓包面：模拟报文，非真实网卡抓包；tracert 不进抓包表。',
        '文本注释输入：新版为画布内联输入（放置后直接打字，Enter 或点别处确认、Esc 取消、双击再编辑）；2026-11-27 便携版仍为旧版方式，桌面壳内可能无法输入、落默认文字。',
        '便携版为 2026-11-27 构建，含抓包、注释、框选多选，但不含设置面板、画布内联注释、启动/停止绿蓝图标与即时悬停提示；需要最新功能请用浏览器本地预览或重新打包。',
        '局域网分享：dev 服务可监听 0.0.0.0，但校园网普遍存在终端隔离，同校他人直连大概率超时；公网静态托管暂缓，后续倾向 Cloudflare Pages。',
      ] },
    ],
  },
];

/* 展平便于搜索与跳转；links 块补全子章节标题 */
export const FLAT_CHAPTERS: HelpChapter[] = (() => {
  const out: HelpChapter[] = [];
  const walk = (list: HelpChapter[]) => {
    for (const c of list) {
      out.push(c);
      if (c.children) walk(c.children);
    }
  };
  walk(HELP_CHAPTERS);
  const byId = new Map(out.map((c) => [c.id, c]));
  for (const c of out) {
    for (const b of c.blocks) {
      if (b.t === 'links') for (const it of b.items) it.label = byId.get(it.id)?.title ?? it.id;
    }
  }
  return out;
})();

export const chapterById = (id: string): HelpChapter | undefined => FLAT_CHAPTERS.find((c) => c.id === id);

export const parentOf = (id: string): string | null => {
  for (const c of FLAT_CHAPTERS) if (c.children?.some((k) => k.id === id)) return c.id;
  return null;
};

export const searchChapters = (q: string): HelpChapter[] => {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  return FLAT_CHAPTERS.filter((c) => {
    if (c.title.toLowerCase().includes(needle)) return true;
    return c.blocks.some((b) => {
      if (b.t === 'p' || b.t === 'h') return b.text.toLowerCase().includes(needle);
      if (b.t === 'ul' || b.t === 'ol') return b.items.some((i) => i.toLowerCase().includes(needle));
      if (b.t === 'table') return b.head.some((h) => h.toLowerCase().includes(needle)) || b.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(needle)));
      return false;
    });
  });
};