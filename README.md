# 白菜数理资料库

[打开资料库](https://yangan8800.github.io/baicai-shuli-resources/)

GitHub Pages 从 `main` 根目录发布。站点用原生 HTML、CSS 和 JavaScript，不需要安装依赖、构建或部署后端。

## 新增一份资料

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

## 本地预览

在仓库根目录运行 `python -m http.server 8000`，再访问 `http://localhost:8000`。搜索、分类、标签和排序会写在网址里，方便复制分享；从详情页返回时会保留它们。

旧试卷仍使用 `2021-math/` 下载页，原 PDF 文件与旧地址不变。
