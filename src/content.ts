/** 点一下物件时做什么 */
export type Reaction =
  /** 只说一句话 */
  | 'none'
  /** 和落地灯共用一个开关 */
  | 'lamp'
  /** 拨一下灯带 */
  | 'neon'
  /** 跳两下 */
  | 'jump'
  /** 压扁再弹回来 */
  | 'squash'
  /** 转一圈 */
  | 'spin'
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
  // 对应网站板块的家具
  { id: 'projects', name: '显示器', section: '项目作品', blurb: '屏幕里放映我的项目，点开看详情。' },
  { id: 'skills', name: '书架', section: '技能与书单', blurb: '每一本书是一项技能或一篇笔记。' },
  { id: 'about', name: '床', section: '关于我', blurb: '最放松的角落，放我的故事和日常。' },
  { id: 'gallery', name: '相框', section: '照片墙', blurb: '挂在墙上的照片、截图和去过的地方。' },
  { id: 'contact', name: '门', section: '联系我', blurb: '推开门就能找到我的联系方式。' },
  { id: 'window', name: '窗户', section: '窗外', blurb: '窗外的天色跟着配色走。' },

  // 开关
  { id: 'lamp', name: '落地灯', reaction: 'lamp' },
  { id: 'bedsideLamp', name: '台灯', reaction: 'lamp' },
  { id: 'neon', name: '灯带', reaction: 'neon' },

  // 小物件
  { id: 'cat', name: '猫咪', reaction: 'purr', lines: ['喵。', '呼噜呼噜。', '它翻了个身，接着睡。'] },
  { id: 'chair', name: '椅子', reaction: 'spin', lines: ['椅子转了一圈。', '再转一圈。'] },
  { id: 'keyboard', name: '键盘', reaction: 'jump', lines: ['咔哒咔哒。', '键盘缝里有饼干渣。'] },
  { id: 'mouse', name: '鼠标', reaction: 'jump', lines: ['点了一下鼠标。'] },
  { id: 'mug', name: '马克杯', reaction: 'jump', lines: ['杯子里的咖啡还热着。'] },
  { id: 'deskBooks', name: '桌上的书', reaction: 'jump', lines: ['两本读到一半的书。'] },
  { id: 'deskPlant', name: '小盆栽', reaction: 'wiggle', lines: ['叶子晃了晃。'] },
  { id: 'drawers', name: '抽屉', reaction: 'drawer', lines: ['抽屉里是数据线，还有一把备用键盘。'] },
  { id: 'desk', name: '书桌', reaction: 'none', lines: ['桌面比看起来整洁一点。'] },
  { id: 'nightstand', name: '床头柜', reaction: 'none', lines: ['床头柜上有点落灰。'] },
  { id: 'standDrawer', name: '抽屉', reaction: 'drawer', lines: ['抽屉里有一副耳机。'] },
  { id: 'pillow', name: '枕头', reaction: 'squash', lines: ['枕头拍起来很软。', '枕头上沾了几根猫毛。'] },
  { id: 'blanket', name: '被子', reaction: 'squash', lines: ['被子还没叠。'] },
  { id: 'slippers', name: '拖鞋', reaction: 'jump', lines: ['一双拖鞋。'] },
  { id: 'plant', name: '绿植', reaction: 'wiggle', lines: ['叶子沙沙响。', '它好像又长高了一点。'] },
  { id: 'rug', name: '地毯', reaction: 'squash', lines: ['地毯软软的。'] },
  { id: 'beanbag', name: '懒人沙发', reaction: 'squash', lines: ['噗。', '陷进去就不想起来了。'] },
  { id: 'shelfItems', name: '搁板上的摆件', reaction: 'jump', lines: ['摆件晃了晃，没掉下来。'] },
  { id: 'shelf', name: '搁板', reaction: 'none', lines: ['一块搁板。'] },

  // 房间本身
  { id: 'floor', name: '地板', reaction: 'none', lines: ['木地板，踩上去会咯吱响。'] },
  { id: 'wall', name: '墙', reaction: 'none', lines: ['墙很结实。'] },
  { id: 'trim', name: '踢脚线', reaction: 'none', lines: ['踢脚线。'] },
]
