/**
 * 技能数据。下面这些是示例，换成你真实会的东西。
 * 每个分类是环带上的一种颜色，分类里的每一项是环带上的一块牌子。
 */
export interface SkillGroup {
  id: string
  /** 分类名，显示在左下角的筛选按钮上 */
  name: string
  /** 这一类牌子的颜色 */
  color: string
  skills: string[]
}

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
