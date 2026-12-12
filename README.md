# personal-website

kami-ay1 的个人网站：一颗可以降落的小星球。

页面从上往下滚，镜头跟着一路降落——远景、环带、轨道、地表，最后落在地面。
星球、环带、小屋、云都是用 Three.js 现场生成的，仓库里没有模型和贴图文件。

目前做完的是前两屏：**首页**（远景）和**技能**（环带）。项目、经历、关于我、联系四屏还没做。

## 跑起来

```bash
npm install
npm run dev      # 开发
npm run build    # 构建，产物在 dist/
npm run preview  # 预览构建结果
```

开发时在网址后面加 `?t=秒数`，可以直接看到某一时刻的画面。

## 改内容

- 文字在 `index.html`。
- 技能在 `src/content.ts`：每个分类是环带上的一种颜色，分类里的每一项是环带上的一块牌子。现在里面是示例数据。

## 代码结构

- `src/main.ts`：把页面和 3D 连起来——每个板块的镜头姿态、滚动切换、悬停名牌。
- `src/scene/rig.ts`：镜头。
- `src/scene/planet.ts`：星球本体。
- `src/scene/noise.ts`：生成地形用的噪声。
- `src/style.css`：样式。
