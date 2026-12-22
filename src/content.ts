/**
 * 网站上的所有文字都在这个文件里。没有内容的地方留空字符串，页面上对应的那一项会自动藏起来。
 */

import type { BrandName } from './ink'

/* ---------- 页眉和页脚 ---------- */

export const site = {
  /** 对外的名字 */
  name: 'kami',
  /** 页眉中间的手写签名，点了回到顶部 */
  handle: 'kami-ay1',
  role: '前端开发',
  place: '杭州',
  /** 手写体的一句话，放在页脚签名上面 */
  tagline: 'attention is all u need',
  /** 联系邮箱。留空的话，页脚的"打个招呼"就只链到下面的链接 */
  email: '1598362368@qq.com',
  links: [{ label: 'GitHub', url: 'https://github.com/kami-ay1' }],
  /** 简历的下载地址（比如 resume.pdf）。留空就不显示"下载简历" */
  resume: '',
}

/* ---------- 开场 ---------- */

/** 技术栈里的一项。tone 是图标底下的小方块底纹：细网点 / 白 / 斜线 */
export interface StackItem {
  name: string
  icon: BrandName
  tone?: 'fine' | 'plain' | 'lines'
}

export interface ChipSlot {
  /** 这几个词轮流出现在胶囊里，第一个是最先显示的。写大范围的名称（设计、网页这种），不写具体项目名 */
  words: string[]
  /** 胶囊里的小图标 */
  icon: 'code' | 'cube' | 'pen'
  /** 图标底下的网点：细网点 / 斜线 / 纯黑 */
  tone: 'fine' | 'lines' | 'solid'
}

export const hero = {
  /** 大标题上面那一小行 */
  eyebrow: `${site.role} · ${site.place}`,
  /** {0} {1} {2} 会被下面三个胶囊替掉 */
  line: '我写{0}，做{1}，也做{2}。',
  slots: [
    { words: ['软件', '网页', '工具'], icon: 'code', tone: 'fine' },
    { words: ['产品', '项目', '原型'], icon: 'cube', tone: 'lines' },
    { words: ['设计', '界面', '交互'], icon: 'pen', tone: 'solid' },
  ] as ChipSlot[],
  /** 大标题下面那行灰字，接一排技术栈 */
  tail: '常用这些：',
  /** 技术栈：图标 + 名称，直接摆出来。图标是项目的标志，能用哪些见 ink.ts 的 BRANDS。
   *  宽屏一行 8 个，所以前 8 个是一行（前端的），后 8 个是一行（工具和后端） */
  stack: [
    { name: 'Vue 3', icon: 'vue', tone: 'fine' },
    { name: 'TypeScript', icon: 'typescript' },
    { name: 'React', icon: 'react' },
    { name: 'uni-app', icon: 'uniapp' },
    { name: '微信小程序', icon: 'wechat' },
    { name: 'Ant Design Vue', icon: 'antdesign' },
    { name: 'Element Plus', icon: 'elementplus' },
    { name: 'qiankun', icon: 'qiankun' },
    { name: 'Vite', icon: 'vite', tone: 'fine' },
    { name: 'Webpack', icon: 'webpack' },
    { name: 'Rspack', icon: 'rspack' },
    { name: 'pnpm', icon: 'pnpm', tone: 'fine' },
    { name: 'Git', icon: 'git', tone: 'lines' },
    { name: 'Node.js', icon: 'node' },
    { name: 'Express', icon: 'express' },
    { name: 'Python', icon: 'python', tone: 'fine' },
  ] as StackItem[],
  /** 两行小字的第一行。第二行由 hero.hire 生成 */
  now: '现在：写前端，接 AI，做开源。',
  hire: '有合适的机会？',
}

/* ---------- 项目：每一块"屏幕"是一个项目 ---------- */

export interface Stat {
  label: string
  value: string
  note?: string
  /** 卡片的底：白 / 网点 / 斜线 */
  tone?: 'plain' | 'dots' | 'lines'
}

export interface Project {
  /** 用在网址里，#后面 */
  id: string
  /** 标题栏中间的英文代号，用像素字显示 */
  code: string
  /** 名字。可以用 | 标出不能拆开的词组，窄屏换行时只在词组之间换 */
  name: string
  /** 简称。页脚的链接和编辑模式下的标记用它，别太长 */
  short: string
  year: string
  role: string
  /** 一两句话说它做了什么 */
  summary: string
  description: string
  focus: string[]
  stack: string[]
  /** 项目地址。没有就留空 */
  url: string
  /** 项目地址那颗按钮上的字 */
  urlLabel: string
  /** 左边大图里的线稿场景：管理后台 / 聊天窗口 / 低代码装修编辑器 */
  scene: 'board' | 'chat' | 'editor'
  /** 点"近景"时镜头推到画面的哪个位置（百分比） */
  closeup: [number, number]
  /** 右边三张小卡片的数字 */
  stats: Stat[]
  /** 小柱状图。没有合适的数字就不要放 */
  chart?: { label: string; note?: string; values: number[] }
  /** 点"细节"后看到的要点 */
  highlights: { title: string; text: string }[]
}

export const projects: Project[] = [
  {
    id: 'crm',
    code: 'XIAOYOU CRM',
    name: '晓柚 CRM |管理平台',
    short: '晓柚 CRM',
    year: '2026',
    role: '前端开发 · 杭州天柚',
    summary: '给服饰零售企业做的 CRM：会员、商品、门店、积分营销和消息通知都在里面，集团总部和各运营中心一起用。',
    description:
      '所属的晓柚新零售产品体系覆盖 300 多个品牌、18 万导购和 6000 万在线会员。我负责商品详情页、购物车、订单管理等核心模块的需求开发和优化，也主导了构建工具的替换。',
    focus: ['实时推送', '长列表性能', '构建提速'],
    stack: ['Vue 3', 'TypeScript', 'Vuex', 'Element Plus', 'Rspack'],
    url: '',
    urlLabel: '查看项目',
    scene: 'board',
    closeup: [76, 83],
    stats: [
      { label: '订单状态延迟', value: '1 秒', note: 'WebSocket 替代轮询' },
      { label: 'SKU 列表渲染', value: '−50%', note: '虚拟滚动', tone: 'dots' },
      { label: '请求数', value: '−80%', note: '服务器主动推送', tone: 'lines' },
    ],
    chart: { label: '构建时间', note: 'Webpack 5 分钟 → Rspack 30 秒', values: [5, 0.5] },
    highlights: [
      { title: '订单状态不用轮询', text: '改用 WebSocket，服务器有变化就主动推。状态更新延迟降到 1 秒，请求数少了 80%。' },
      { title: 'SKU 列表不卡', text: '上虚拟滚动，渲染和请求都只管看得见的那一段，列表渲染时间减少 50%。' },
      { title: '构建从五分钟到 30 秒', text: '主导把 Webpack 换成 Rspack，改完开发体验完全不一样。' },
      { title: '日常', text: '维护商品详情页、购物车、订单管理等核心模块的需求开发和优化。' },
    ],
  },
  {
    id: 'studio',
    code: 'STORE AI',
    name: '店搭 AI',
    short: '店搭 AI',
    year: '2026',
    role: '前端开发 · 开源',
    summary: '给服饰零售门店用的 AI 创作平台：说一句话选品，Agent 出搭配方案，再生成营销图片。',
    description:
      '开源，在本机就能跑：商品用 CSV 导入，Qdrant 做语义检索，搭配 Agent 和生图直接调用模型接口，不经过中间平台。',
    focus: ['语义检索', 'Agent 工具调用', 'SSE'],
    stack: ['Vue 3', 'TypeScript', 'Node.js', 'Qdrant', 'Vercel AI SDK'],
    url: 'https://github.com/kami-ay1/retail-store-ai-studio',
    urlLabel: '在 GitHub 看',
    scene: 'chat',
    closeup: [56, 36],
    stats: [
      { label: '单次导入', value: '2000', note: '条商品，CSV' },
      { label: 'Agent 工具', value: '3', note: '搜商品 · 读详情 · 出搭配', tone: 'dots' },
      { label: '执行过程', value: 'SSE', note: '状态和工具调用实时可见', tone: 'lines' },
    ],
    highlights: [
      { title: '一句话选品', text: '输入"夏季办公室日常穿着，清爽不闷热"这样的要求，按语义相关性在本店商品里找，可以只看有库存的。' },
      { title: 'Agent 出搭配', text: '三个工具：搜商品、读商品详情、保存搭配方案。每一步的执行状态和工具调用记录通过 SSE 推到问答窗口，商家能看着它做。' },
      { title: '从方案到图', text: '采纳搭配方案后直接进入生图流程，用模特图和商品图生成搭配图。' },
      { title: '批量导入', text: 'CSV 一次最多导入 2000 条商品，素材和商品关联好，创作时直接复用。' },
    ],
  },
  {
    id: 'mall',
    code: 'MALL',
    name: '会员商城与|低代码装修平台',
    short: '会员商城',
    year: '2026',
    role: '项目 · 前端',
    summary: '一套面向 H5 和微信小程序的会员商城，加一个低代码装修平台：运营在后台配页面，商城跟着变。',
    description:
      '把原生商城迁到 uni-app，商品列表、详情、优惠券、购物车一套代码跑多个平台；装修平台里做了商品、商品分组这些物料，运营自己调整商品来源和展示样式。',
    focus: ['多端复用', '低代码物料', '数据一致性'],
    stack: ['uni-app', 'Vue 3', 'TypeScript', 'Pinia', 'Ant Design Vue'],
    url: '',
    urlLabel: '查看项目',
    scene: 'editor',
    closeup: [98, 36],
    stats: [
      { label: '商品模块', value: '4', note: '列表、详情、优惠券、购物车' },
      { label: '运行端', value: '2', note: 'H5 和微信小程序', tone: 'dots' },
      { label: '提交路径', value: '3', note: '保存、预览、草稿', tone: 'lines' },
    ],
    highlights: [
      { title: '跨页选商品不丢', text: '封装商品搜索、分组筛选和跨页选择，用 ID 去重、数量校验和异步确认保护，解决翻页后选择丢失、重复选品、取消弹窗后还提交旧结果的问题。' },
      { title: '装修物料', text: '商品、商品分组做成物料，支持大图、双列等布局，复用同一套展示组件和属性协议。' },
      { title: '所见即所存', text: '编辑预览和接口提交的数据长得不一样，就封装了统一的序列化逻辑，覆盖保存、预览、草稿三条路径，兼容既有接口。' },
      { title: '少维护一份逻辑', text: '迁移原生商城时复用既有接口并适配多个平台，同一套业务逻辑不用在每端再写一遍。' },
    ],
  },
]

/* ---------- 关于我 ---------- */

export interface SkillGroup {
  name: string
  items: string[]
  /** 前几项算"天天在用"，会涂黑 */
  main: number
}

export const about = {
  code: 'PROFILE',
  name: '关于我',
  /** 标题。| 标出不能拆开的词组 */
  title: '我是|全栈 coder，|坐标杭州，|也把 AI 接进|开发流程。',
  paragraphs: [
    `我是 ${site.name}，GitHub 上叫 ${site.handle}。我是全栈 coder，在写代码，做开源；白天的工作是前端，主要写 Vue 3、TypeScript 和小程序。`,
    '做过服饰零售的 CRM、文旅管理平台，也做过会员商城和低代码装修平台。习惯把慢的地方调快：虚拟滚动、WebSocket、换构建工具这些事都干过。',
    '在杭州西软实习时，设计过一套 AI 辅助的开发流程：把后台 CRUD 和表单页的 Prompt 做成模板，配上 Avue 的 JSON 配置，页面能自动生成，开发效率提升三成左右。',
    '最近花时间最多的是 AI 和工程怎么接起来：用 Codex、Claude Code 辅助开发，用 Coze、SSE 和向量检索把 Agent 做进产品。',
  ],
  skills: [
    { name: '前端', items: ['Vue 3', 'TypeScript', 'React', 'uni-app', '微信小程序', 'qiankun', 'Element Plus', 'Ant Design Vue'], main: 3 },
    { name: '工程', items: ['Vite', 'Webpack', 'Rspack', 'pnpm', 'Git', '性能优化'], main: 2 },
    { name: '后端与 AI', items: ['Node.js', 'Express', 'NestJS', 'Coze', 'SSE', 'Qdrant', 'Python'], main: 2 },
    { name: '其他', items: ['英语四级', 'PETS-2'], main: 0 },
  ] as SkillGroup[],
  timeline: [
    { year: '2022.09', event: '入学 · 浙江科技大学 数字媒体技术' },
    { year: '2025.09', event: '杭州西软 · 前端开发实习生，qiankun 微前端的文旅平台' },
    { year: '2026.04', event: '杭州天柚 · 前端开发，晓柚 CRM 和魔柚 AI 商家平台' },
    { year: '2026.06', event: '本科毕业' },
    { year: '2026.07', event: '多端会员商城与低代码装修平台' },
    { year: '现在', event: '在杭州，写代码，做开源' },
  ],
  /** 开源仓库 */
  oss: [
    { name: 'retail-store-ai-studio', lang: 'TypeScript', note: '店搭 AI：零售门店的商品搭配与营销创作平台，Agent、SSE 和 Qdrant 语义检索。', url: 'https://github.com/kami-ay1/retail-store-ai-studio' },
    { name: '3b1b-style-video-skill', lang: 'Python', note: '给 AI 助手用的 skill：把 3Blue1Brown 风格的中文讲解视频做成一条流水线，Manim 动画、逐词同步的旁白和字幕、配乐。', url: 'https://github.com/kami-ay1/3b1b-style-video-skill' },
    { name: '3blue1brown-style-video', lang: 'Python', note: '用 Manim 做的讲解视频。第 1 期：Java 静态字段与静态方法。', url: 'https://github.com/kami-ay1/3blue1brown-style-video' },
    { name: 'Travel-diary-uni-app-project', lang: 'Vue', note: 'uni-app 旅游笔记小程序。', url: 'https://github.com/kami-ay1/Travel-diary-uni-app-project' },
  ],
}

/* ---------- 页脚 ---------- */

export const footer = {
  statement: '我喜欢做新东西，也喜欢把旧东西改好。',
  hello: '打个招呼',
  helloSub: '有合适的机会、项目想聊，或者只是想认识一下，都可以写邮件。',
}
