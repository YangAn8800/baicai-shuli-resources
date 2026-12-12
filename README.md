# 白菜数理资料库

[打开资料库](https://yangan8800.github.io/baicai-shuli-resources/)

GitHub Pages 从 `main` 根目录发布。站点用原生 HTML、CSS 和 JavaScript，不需要安装依赖、构建或部署后端。

## 用管理页维护资料

打开 [资料管理页](https://yangan8800.github.io/baicai-shuli-resources/admin/)。管理页加载当前公开目录，在本页暂存变更，不需要登录，也不要求提供 GitHub 密钥。

1. 新增资料时填写标题、分类、编号、标签和简介，并选择已确认可公开的 PDF。编辑旧资料时保留原编号、链接和 PDF。
2. 点「预览这一条」检查读者看到的内容，再点「保存到暂存区」。刷新或关闭页面前请先导出。
3. 下载变更 ZIP，按目录结构把 `data/catalog.json` 和新增的 `files/*.pdf` 提交到仓库。若其他人已更新目录，先合并最新改动，不覆盖他们的条目。
4. 运行 `node scripts/check.cjs`，通过后提交到 `main`。导出不会自动发布，只有提交到仓库后公开站点才会更新。

## 手工新增一份资料

1. 把已确认可以公开的 PDF 放进独立目录，使用英文、数字和短横线命名，例如 `files/circular-motion.pdf`。
2. 在 [`data/catalog.json`](data/catalog.json) 的数组末尾添加一条记录。沿用已有的分类名称和标签；如需新增分类或标签，直接填写即可。
3. 运行 `node scripts/check.cjs`，通过后提交到 `main`。目录会自动更新。普通详情页使用 `detail.html?id=资料ID`，不需要另外编写 HTML。

| 字段 | 用途 |
| --- | --- |
| `id` | 唯一的英文短 ID，例如 `circular-motion`；链接发出去后不要改 |
| `title`、`summary` | 资料标题和列表简介 |
| `category`、`tags` | 一个分类和一组标签，例如 `高中物理`、`["圆周运动", "专题讲义"]` |
| `dateAdded` | 收录日期，格式 `YYYY-MM-DD` |
| `file` | PDF 在仓库里的相对路径，不加开头的 `/` |
| `description`、`source` | 可选，详情介绍和来源；未填介绍时使用简介 |
| `pages`、`paperSize`、`bytes` | 可选，页数、纸型、大小 |
| `downloadName` | 可选，下载时建议使用的文件名 |
| `page` | 通常不填。只用于保留旧的独立详情页地址，例如 `2021-math/` |
| `editions` | 同一资源的多个 PDF 版本。每个版本填写 `label`、`file`、`pages`、`bytes` 和可选的 `paperSize`、`downloadName`，主 `file` 须在其中。 |

## 本地预览

在仓库根目录运行 `python -m http.server 8000`，再访问 `http://localhost:8000`。搜索、分类、标签、排序和页码会写在网址里，方便复制分享；从详情页返回时会保留它们。每页最多 8 条资料。

详情页可以在新标签页预览，也可以直接下载 PDF。「联系方式」有独立页面 `contact/`，可从顶部导航或页脚进入。该页放置授权公开的个人微信头像与二维码、公众号名称、邮箱和手机号。维护工具在 `admin/`，可通过本地预览地址打开。

旧试卷仍使用 `2021-math/` 下载页，原 PDF 文件与旧地址不变。
