/** 点一下物件时做什么 */
export type Reaction =
  /** 只说一句话 */
  | 'none'
  /** 顶灯的开关 */
  | 'lamp'
  /** 跳两下 */
  | 'jump'
  /** 压扁再弹回来 */
  | 'squash'
  /** 左右晃 */
  | 'wiggle'
  /** 弹出来再推回去 */
  | 'drawer'
  /** 猫：拱一下 */
  | 'purr'

/**
 * 房间里的每样东西。id 与 scene/room.ts 里登记的可点击物件一致。
 * 带板块的进面板；其余的点一下做个小动画、说句话。
 */
export interface Thing {
  id: string
  /** 悬停时显示的名字 */
  name: string
  /** 对应的网站板块。有的话点一下镜头推近，面板里放这个板块 */
  section?: string
  /** 进板块时面板里的说明 */
  blurb?: string
  reaction?: Reaction
  /** 点一下后对话框里轮换显示的话 */
  lines?: string[]
}

export const things: Thing[] = [
  // 对应网站板块的东西
  { id: 'projects', name: '显示器', section: '项目作品', blurb: '屏幕里放着我的项目，点开看详情。' },
  { id: 'skills', name: '搁板', section: '技能与书单', blurb: '每一层搁板是一类技能，小摆件是一篇篇笔记。' },
  { id: 'about', name: '床', section: '关于我', blurb: '最放松的角落，放我的故事和日常。', reaction: 'squash' },
  { id: 'gallery', name: '照片墙', section: '照片墙', blurb: '挂在墙上的画、海报和去过的地方。' },
  { id: 'contact', name: '手机', section: '联系我', blurb: '手机亮了，这里放我的联系方式。' },
  { id: 'window', name: '窗户', section: '窗外', blurb: '窗外的天色跟着配色走。' },

  // 开关
  { id: 'lamp', name: '吊灯', reaction: 'lamp' },

  // 小物件
  { id: 'cat', name: '猫咪', reaction: 'purr', lines: ['喵。', '呼噜呼噜。', '它翻了个身，接着睡。'] },
  { id: 'led', name: '电子钟', reaction: 'none', lines: ['电子钟上的时间是准的。'] },
  { id: 'keyboard', name: '键盘', reaction: 'jump', lines: ['咔哒咔哒。', '键盘缝里有饼干渣。'] },
  { id: 'cube', name: '红色小音箱', reaction: 'squash', lines: ['咚。', '它闷闷地响了一声。'] },
  { id: 'scope', name: '小仪器', reaction: 'wiggle', lines: ['绿色的线一跳一跳的。', '没人知道它在测什么。'] },
  { id: 'meter', name: '频谱屏', reaction: 'jump', lines: ['柱子跟着音乐忽高忽低。'] },
  { id: 'tower', name: '主机', reaction: 'none', lines: ['风扇轻轻地转。', '里面的线比看起来整齐。'] },
  { id: 'figurines', name: '摆件', reaction: 'jump', lines: ['摆件晃了晃，没掉下来。', '每一个都是喜欢过的角色。'] },
  { id: 'flowers', name: '花', reaction: 'wiggle', lines: ['花瓣抖了抖。', '该换水了。'] },
  { id: 'potted', name: '多肉', reaction: 'wiggle', lines: ['它不怎么需要人管。', '叶子厚厚的。'] },
  { id: 'cushion', name: '坐垫', reaction: 'squash', lines: ['坐垫软软的。', '陷下去又鼓回来。'] },
  { id: 'photos', name: '相片', reaction: 'none', lines: ['三张看不太清的旧照片。', '照片里的人都在笑。'] },
  { id: 'speaker', name: '音箱', reaction: 'squash', lines: ['音箱闷闷地响了一下。'] },
  { id: 'chair', name: '椅子', reaction: 'wiggle', lines: ['椅子晃了晃。', '坐垫还是热的。'] },
  { id: 'drawers', name: '抽屉', reaction: 'drawer', lines: ['抽屉里是数据线，还有一把备用键盘。'] },
  { id: 'curtain', name: '窗帘', reaction: 'none', lines: ['深色的窗帘，拢在窗边。'] },
  { id: 'rug', name: '地毯', reaction: 'squash', lines: ['地毯软软的。'] },
  { id: 'dresser', name: '斗柜', reaction: 'none', lines: ['斗柜里塞满了杂物。'] },
  { id: 'desk', name: '书桌', reaction: 'none', lines: ['桌面比看起来整洁一点。'] },

  // 房间本身
  { id: 'floor', name: '地板', reaction: 'none', lines: ['木地板，踩上去会咯吱响。'] },
  { id: 'wall', name: '墙', reaction: 'none', lines: ['墙很结实。'] },
]
