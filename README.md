# 海拉鲁 · 双子驿站

一座可以在浏览器里转动的四季微缩沙盘，灵感来自《塞尔达传说：旷野之息》。春天坐在两棵樱花树下，入夜后点起篝火。到了圣诞夜，拉远镜头就能把整座驿站装进水晶球。

**[在线体验](https://xy7275.github.io/hylian-stable-share/)** · [打开留言簿](https://xy7275.github.io/hylian-stable-share/?book=1) · [下载完整 ZIP](https://github.com/xy7275/hylian-stable-share/archive/refs/heads/main.zip) · [查看单文件版](offline/hylian-stable.html) · [本地开发](#本地开发)

| 春日 · 双樱 | 圣诞夜 · 水晶球 |
| :---: | :---: |
| ![双樱下的马头圆帐，莲池的水从岩层缺口流下，暗河边亮着一盏灯](docs/images/spring.png) | ![月光下，飘雪的水晶球包裹着点亮灯火的驿站](docs/images/snow-globe.png) |

## 打开驿站

**在线体验**　用支持 WebGL 2 的桌面浏览器[打开驿站](https://xy7275.github.io/hylian-stable-share/)，无需安装。

**离线体验**　下载并解压 ZIP，进入 `offline` 目录，双击 `hylian-stable.html`。模型、贴图和声音都在这一个文件里，可以断网使用。

**单独下载 HTML**　右键点击 [hylian-stable.html](https://github.com/xy7275/hylian-stable-share/raw/refs/heads/main/offline/hylian-stable.html)，选择「链接另存为」，保留 `.html` 后缀。直接点击这个链接时，浏览器可能会显示源码。

首次进入可以点左侧的「旅人巡游」，让镜头带你绕行一圈。想自己逛时，拖动鼠标旋转，用滚轮缩放，点「复原视角」回到驿站正面。

| 想做什么 | 操作 |
| --- | --- |
| 看四季和月色 | 在「四时」切换季节，打开「天色」调整时间、流速和晴雨雪。 |
| 找到地下暗河 | 点击正面瀑布右边的洞口，或[直接打开溶洞近景](https://xy7275.github.io/hylian-stable-share/?view=grotto)，看煤油灯的倒影随水波晃动。双击场景或点「复原视角」返回。 |
| 看圣诞水晶球 | 点「圣诞」，在复原视角点一次「－」或向后滚动，也可以[直接打开水晶球](https://xy7275.github.io/hylian-stable-share/?view=globe)。点「摇一摇」或按住左键快速来回拖动，让积雪在球里打旋。慢慢拖动可环绕欣赏，放大后能重新看到岩层和暗河。 |
| 围着篝火煮一锅汤 | 点「篝火与料理锅」，挑选 2～3 样食材，按提示掌握火候。再次点篝火可以熄火，音量在「天色」里调节。 |
| 探索驿站 | 点「STABLE 门头」看铜铃，给旅马喂苹果，或寻找藏在场景里的呀哈哈。在「手账」里查看收集进度。 |
| 留句话或带走照片 | 点「留言」打开留言簿，每页 3 条，点纸角、翻页按钮或按左右方向键翻阅。点「明信片」保存当前画面的 PNG。 |

## 旅人留言和私人手记

**旅人留言**　在线版无需注册。署名可以留空，写好后点「公开留言」或按 Ctrl / ⌘ + Enter。其他访客可以看到署名和正文，也可以回复、点赞或取消点赞。公开留言保存在 Supabase 东京区域，请勿留下联系方式等隐私信息。

打开留言簿时自动同步。翻阅旧页时，点「有新留言」回到最新一页。断网时请保留当前标签页，恢复连接后可以重新发送草稿。

**删除留言**　用发表时的浏览器点自己留言旁的「×」。删除主留言会同时删除下面的回复。作者身份由浏览器本地的随机标识识别，清除站点数据、更换设备或退出无痕窗口后，无法找回原来的删除权限。

**私人手记**　旧版留言自动保留在「私人手记」中，最多 30 条，不会自动上传。离线版只提供本地手记。「驿站夜话」与圣诞树挂签沿用本地内容。

**存档提示**　私人手记、相框照片和游戏进度均保存在当前浏览器中。更换设备、浏览器或文件路径前，可在「手账 → 存档码」复制游戏进度。存档码不包含留言和照片，分享 HTML 也不会带上这些个人记录。

## 本地开发

项目使用 Three.js、TypeScript 和 Vite。建议使用 Node.js 24 及 npm。

```sh
git clone https://github.com/xy7275/hylian-stable-share.git
cd hylian-stable-share
npm ci
npm run dev
```

在浏览器中打开终端显示的地址，默认是 <http://localhost:5173>。根目录的 `index.html` 是 Vite 开发入口。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 检查镜头轨迹和球内雪花运动，并在本地临时 PostgreSQL 环境中检查留言权限、回复、翻页、重试和限流 |
| `npm run typecheck` | 检查 TypeScript 类型 |
| `npm run build` | 构建网页版到 `dist/` |
| `npm run preview` | 在本地预览已构建的网页版 |
| `npm run build:single` | 将源码和资源打包，更新 `offline/hylian-stable.html` |

### 配置自己的留言簿（可选）

本地开发和其他域名默认使用本地手记。要给自己的站点启用公开留言，可以创建独立的 Supabase 项目，在 SQL Editor 中按顺序运行 [数据库迁移](supabase/migrations)，然后在项目根目录的 `.env.local` 中设置下列变量并重启 Vite。

```dotenv
VITE_SUPABASE_URL=https://你的项目编号.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_你的可发布密钥
```

这两个值会打包进网页，只能使用可发布密钥。请勿将数据库密码、secret 或 service_role 密钥放进前端。部署自己的站点时，在构建步骤中传入同名变量。离线构建始终禁用同步。

数据库仅向网页提供分页读取和受限写入接口，实时通知只发送版本号。每个浏览器标识每分钟最多发布 6 条留言或回复，写操作合计最多 48 次，全站每分钟最多 240 次。匿名标识可以重置，限流只用于减少重复操作和刷屏。

## 自动部署

每次推送到 `main` 分支时，[GitHub Actions](https://github.com/xy7275/hylian-stable-share/actions/workflows/pages.yml) 会安装锁定的依赖、检查类型、运行自动化测试、按站点路径构建网页版，再将 `dist/` 发布到 GitHub Pages。也可以在工作流页面选择 **Run workflow**，从 `main` 手动重新发布。

在线版和离线版的浏览器存储相互独立。部署只更新在线版，离线文件的更新方式见下方说明。

## 目录结构

```text
.github/workflows/    GitHub Pages 自动部署
docs/images/          README 实机截图
offline/              可直接分享的单文件版
src/
├── assets/           本地音效文件
├── audio/            音频播放与曲目数据
├── config/           镜头、场景热点与四季配色
├── game/             料理、旅马、寻宝和存档
├── scene/            场景环境、光照、材质、贴图和季节切换
│   ├── effects/      晨雾、水面与季节粒子
│   └── models/       驿站、树木、篝火、沙盘底座与水晶球
│       └── section/  岩层剖面、溢流瀑布、溶洞和地下暗河
├── styles/           界面样式
├── ui/               手账、留言翻页、照片墙和明信片
└── main.ts           场景初始化与交互入口
supabase/migrations/  留言簿表结构、权限、读写接口与实时通知
tests/                留言簿、镜头和雪花运动测试
index.html            页面结构
vite.config.ts        网页版与离线版构建配置
```

修改场景或界面后，运行 `npm run build:single` 并一同提交更新后的离线文件。开发依赖、日志和 `dist/` 由 Git 忽略。
