/** 房间里的物件与网站板块的对应关系。id 与 scene/room.ts 里注册的可点击物件一致 */
export interface Zone {
  id: string
  /** 房间里的物件 */
  item: string
  /** 对应的网站板块 */
  section: string
  /** 这个角落打算放什么 */
  blurb: string
}

export const zones: Zone[] = [
  { id: 'projects', item: '显示器', section: '项目作品', blurb: '屏幕里放映我的项目，点开看详情。' },
  { id: 'skills', item: '书架', section: '技能与书单', blurb: '每一本书是一项技能或一篇笔记。' },
  { id: 'about', item: '床', section: '关于我', blurb: '最放松的角落，放我的故事和日常。' },
  { id: 'gallery', item: '相框', section: '照片墙', blurb: '挂在墙上的照片、截图和去过的地方。' },
  { id: 'contact', item: '门', section: '联系我', blurb: '推开门就能找到我的联系方式。' },
  { id: 'window', item: '窗户', section: '窗外', blurb: '窗外的天色跟着氛围走。' },
  { id: 'lamp', item: '落地灯', section: '灯光开关', blurb: '点亮或熄灭房间里的灯。' },
  { id: 'cat', item: '猫咪', section: '彩蛋', blurb: '嘘，它在睡觉。' },
]
