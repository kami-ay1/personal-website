/**
 * 网站上的所有文字都在这个文件里。现在放的是示例，换成你自己的就行。
 * 没有内容的地方留空字符串，页面上对应的那一项会自动藏起来。
 */

/* ---------- 页眉和页脚 ---------- */

export const site = {
  /** 页眉中间的手写签名，点了回到顶部 */
  name: 'kami-ay1',
  /** 联系邮箱。留空的话，页脚的"打个招呼"就只链到下面的链接 */
  email: '',
  links: [{ label: 'GitHub', url: 'https://github.com/kami-ay1' }],
  /** 简历的下载地址（比如 resume.pdf）。留空就不显示"下载简历" */
  resume: '',
}

/* ---------- 开场 ---------- */

export interface ChipSlot {
  /** 这几个词轮流出现在胶囊里，第一个是最先显示的 */
  words: string[]
  /** 胶囊里的小图标 */
  icon: 'code' | 'wrench' | 'cube'
  /** 图标底下的网点：细网点 / 斜线 / 纯黑 */
  tone: 'fine' | 'lines' | 'solid'
}

export const hero = {
  /** {0} {1} {2} 会被下面三个胶囊替掉 */
  line: '我做{0}，写{1}，也搭{2}。',
  slots: [
    { words: ['网站', '看板', '小程序'], icon: 'code', tone: 'fine' },
    { words: ['工具', '脚本', '插件'], icon: 'wrench', tone: 'lines' },
    { words: ['界面', '组件', '动效'], icon: 'cube', tone: 'solid' },
  ] as ChipSlot[],
  /** 大标题下面那行灰字，接一排词标 */
  tail: '常用这些，也给这些团队做过事：',
  /** 词标。style 决定它用哪种字重和字距，看起来像不同的标志 */
  marks: [
    { text: 'Vue', style: 'bold' },
    { text: 'NUXT', style: 'wide' },
    { text: 'TypeScript', style: 'semi' },
    { text: 'Node.js', style: 'mono' },
    { text: '校园团队', style: 'round' },
    { text: '开源社区', style: 'serif' },
  ],
  /** 两行小字 */
  now: '现在：在做一个让任务自己排队的小工具。',
  hire: '想一起做点东西？',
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
  name: string
  year: string
  role: string
  /** 一两句话说它做了什么 */
  summary: string
  description: string
  focus: string[]
  stack: string[]
  /** 项目地址。没有就留空 */
  url: string
  /** 左边大图里的线稿场景：任务看板 / 聊天 / 3D 展厅 */
  scene: 'board' | 'chat' | 'world'
  /** 点"近景"时镜头推到画面的哪个位置（百分比） */
  closeup: [number, number]
  /** 右边三张小卡片的数字 */
  stats: Stat[]
  /** 每周完成的数量，画成小柱状图，最后一个会涂黑 */
  chart: number[]
  /** 点"细节"后看到的要点 */
  highlights: { title: string; text: string }[]
}

export const projects: Project[] = [
  {
    id: 'starmap',
    code: 'STARMAP',
    name: '星图 · 团队任务看板',
    year: '2025',
    role: '独立开发',
    summary: '把任务、进度和负责人放进一块看板，拖一下就能改状态。',
    description:
      '给五个人以内的小团队做的任务看板。每个人一眼能看到自己在做什么、卡在哪一步；站会的时候投到屏幕上，十分钟就能开完。',
    focus: ['看板交互', '实时同步', '设计系统'],
    stack: ['Vue', 'Node.js', 'WebSocket'],
    url: '',
    scene: 'board',
    closeup: [58, 72],
    stats: [
      { label: '进行中', value: '128', note: '本周新增 14 条' },
      { label: '按时完成', value: '96%', tone: 'dots' },
      { label: '团队评分', value: '4.9', tone: 'lines' },
    ],
    chart: [34, 58, 46, 80, 64, 104, 88],
    highlights: [
      { title: '拖一下就改状态', text: '卡片跟着鼠标走，松手前就能看到它会落在哪一列。' },
      { title: '不用刷新', text: '别人改了什么，你的屏幕上会立刻多一个小红点。' },
      { title: '一块屏幕讲清楚', text: '站会模式会把每个人手上的事按人排好，字体放到最后一排也看得见。' },
    ],
  },
  {
    id: 'echo',
    code: 'ECHO',
    name: '回声 · 语音笔记',
    year: '2024',
    role: '前端 + 交互设计',
    summary: '按住说话，松手就变成一条带文字的笔记，还能接着往下问。',
    description:
      '一个手机上的语音笔记应用。说完一段话，它会整理成文字并标出里面的待办；对着笔记继续提问，它会从你以前说过的内容里找答案。',
    focus: ['语音交互', '信息整理', '移动端'],
    stack: ['uni-app', 'Node.js', 'MySQL'],
    url: '',
    scene: 'chat',
    closeup: [56, 36],
    stats: [
      { label: '笔记条数', value: '2.4k', note: '三个月的用量' },
      { label: '转写准确', value: '93%', tone: 'dots' },
      { label: '回头率', value: '61%', tone: 'lines' },
    ],
    chart: [22, 40, 36, 62, 74, 96, 90],
    highlights: [
      { title: '按住就能说', text: '不用找按钮，按住屏幕任意位置开始，松手就存下来。' },
      { title: '自动挑出待办', text: '说了"明天要交"，它会单独列一条，到时间提醒你。' },
      { title: '接着问', text: '问"上周说过什么"，它会把相关的几条笔记翻出来。' },
    ],
  },
  {
    id: 'orbit',
    code: 'ORBIT',
    name: '轨道 · 网页里的 3D 展厅',
    year: '2024',
    role: '课程设计 · 前端',
    summary: '不用装软件，打开网页就能在展厅里走来走去看作品。',
    description:
      '毕业设计的前身：把一个展厅搬进浏览器。用键盘走路、用鼠标看，点一下展品会凑近看细节。重点是让页面在普通笔记本上也能保持流畅。',
    focus: ['3D 交互', '性能优化', '镜头'],
    stack: ['TypeScript', 'WebGL', 'Vite'],
    url: '',
    scene: 'world',
    closeup: [52, 60],
    stats: [
      { label: '展品', value: '36', note: '分三个展区' },
      { label: '平均帧率', value: '58', tone: 'dots', note: '核显笔记本' },
      { label: '首屏加载', value: '1.8s', tone: 'lines' },
    ],
    chart: [48, 52, 60, 66, 70, 78, 82],
    highlights: [
      { title: '走着看', text: 'WASD 走路、鼠标转头，和玩游戏一样，不用学。' },
      { title: '轻', text: '模型按远近分级，远处的先放一个轮廓，走近了再换细的。' },
      { title: '镜头不晕', text: '转弯和加速都有缓动，看久了不头晕。' },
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
  title: '前端开发，喜欢把想法做成能点、能玩的东西。',
  paragraphs: [
    '我是 kami-ay1。平时主要写前端，Vue 和 TypeScript 用得最多，后端也能自己从零搭起来。',
    '下班以后会折腾一些小工具和网页里的 3D 场景，这个站就是其中之一。',
    '不做东西的时候，我喜欢拍照、看电影、出去走走。',
  ],
  skills: [
    { name: '前端', items: ['HTML / CSS', 'JavaScript', 'TypeScript', 'Vue', 'Nuxt', 'uni-app'], main: 3 },
    { name: '后端', items: ['Node.js', 'Java', 'Spring Boot', 'MySQL'], main: 1 },
    { name: '工具', items: ['Git', 'Docker', 'Linux', 'Vite'], main: 1 },
  ] as SkillGroup[],
  timeline: [
    { year: '2022', event: '入学 · 计算机系' },
    { year: '2023', event: '第一个上线的小项目' },
    { year: '2024', event: '实习 · 前端开发' },
    { year: '2025', event: '毕业设计 · 团队任务看板' },
    { year: '现在', event: '在找下一件想做的事' },
  ],
}

/* ---------- 页脚 ---------- */

export const footer = {
  statement: '我喜欢做新东西，也喜欢把旧东西改好。',
  hello: '打个招呼',
  helloSub: '有项目想聊，或者只是想认识一下，都可以。',
}
