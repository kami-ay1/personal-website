/**
 * 网站上的所有内容都在这个文件里。下面这些是示例，换成你自己的。
 */

/* ---------- 技能 ---------- */

export interface SkillGroup {
  id: string
  /** 分类名，显示在筛选按钮上 */
  name: string
  /** 这一类牌子的颜色 */
  color: string
  skills: string[]
}

/** 每个分类是环带上的一种颜色，分类里的每一项是环带上的一块牌子 */
export const skillGroups: SkillGroup[] = [
  {
    id: 'frontend',
    name: '前端',
    color: '#f6bd93',
    skills: ['HTML / CSS', 'JavaScript', 'TypeScript', 'Vue', 'Nuxt', 'Three.js', 'uni-app'],
  },
  {
    id: 'backend',
    name: '后端',
    color: '#98d6bc',
    skills: ['Node.js', 'Java', 'Spring Boot', 'MySQL', 'MongoDB'],
  },
  {
    id: 'tools',
    name: '工具',
    color: '#b4c2ee',
    skills: ['Git', 'Docker', 'Linux', 'Vite'],
  },
]

/* ---------- 项目 ---------- */

export interface Project {
  name: string
  /** 一句话说它做了什么 */
  summary: string
  stack: string[]
  /** 项目地址。没有就删掉这一行 */
  url?: string
}

/** 每一项是绕着星球飞的一颗卫星，也是"项目"那一屏的一张卡片 */
export const projects: Project[] = [
  { name: '项目名称', summary: '一句话说明它做了什么。', stack: ['Vue', 'Node.js', 'MySQL'] },
  { name: '项目名称', summary: '一句话说明它做了什么。', stack: ['Three.js', 'TypeScript'] },
  { name: '项目名称', summary: '一句话说明它做了什么。', stack: ['Java', 'Spring Boot'] },
  { name: '项目名称', summary: '一句话说明它做了什么。', stack: ['Nuxt', 'Uni-app'] },
]

/* ---------- 经历 ---------- */

export interface TimelineEntry {
  year: string
  event: string
}

/** 每一项是小路上的一面小旗，从靠近小屋的那头排到海边 */
export const timeline: TimelineEntry[] = [
  { year: '2022', event: '入学 · 计算机系' },
  { year: '2023', event: '第一个上线的小项目' },
  { year: '2024', event: '实习 · 前端开发' },
  { year: '2025', event: '毕业设计' },
  { year: '现在', event: '在做的事' },
]

/* ---------- 关于我 ---------- */

export interface Photo {
  /** 写在拍立得下面的一句话 */
  caption: string
  /** 现在放的是三种占位插画：日出、海、星空 */
  art: 'dawn' | 'sea' | 'night'
}

export const about = {
  paragraphs: [
    '（示例文字）我是 kami-ay1，一个喜欢把想法做成能点、能玩的东西的人。',
    '（示例文字）平时主要写前端，也折腾后端和 3D。这颗小星球就是下班后的练手。',
    '（示例文字）不做东西的时候，我喜欢拍照、看电影、出去走走。',
  ],
  photos: [
    { caption: '照片说明', art: 'dawn' },
    { caption: '照片说明', art: 'sea' },
    { caption: '照片说明', art: 'night' },
  ] as Photo[],
}

/* ---------- 联系 ---------- */

export const contact = {
  /** 留言表单会把内容发到这个邮箱。留空的话，表单会提示访客改用下面的方式联系 */
  email: '',
  links: [{ label: 'GitHub', url: 'https://github.com/kami-ay1' }],
}
