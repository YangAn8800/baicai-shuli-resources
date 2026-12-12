# 白菜数理资料库

[打开资料库](https://yangan8800.github.io/baicai-shuli-resources/)

GitHub Pages 从 `main` 根目录发布。站点用原生 HTML、CSS 和 JavaScript，不需要安装依赖、构建或部署后端。

## 用管理页维护资料

打开 [资料管理页](https://yangan8800.github.io/baicai-shuli-resources/admin/)。管理页加载当前公开目录，在本页暂存变更，不需要登录，也不要求提供 GitHub 密钥。

1. 新增资料时填写考试年份、地点、年级、阶段、学科、资料编号和简介，并选择已确认可公开的 PDF。编辑旧资料时保留原编号、链接和 PDF。
2. 点「预览这一条」检查读者看到的内容，再点「保存到暂存区」。刷新或关闭页面前请先导出。
3. 下载变更 ZIP，按目录结构把 `data/catalog.json` 和新增的 `files/*.pdf` 提交到仓库。若其他人已更新目录，先合并最新改动，不覆盖他们的条目。
4. 运行 `node scripts/check.cjs`，通过后提交到 `main`。导出不会自动发布，只有提交到仓库后公开站点才会更新。

## 手工新增一份资料

1. 把已确认可以公开的 PDF 放进独立目录，使用英文、数字和短横线命名，例如 `files/circular-motion.pdf`。
2. 在 [`data/catalog.json`](data/catalog.json) 的数组末尾添加一条记录。试卷填写 `exam` 五项信息与对应的标准标题；新增取值会自动出现在筛选项中。其他资料可以不填 `exam`。
3. 运行 `node scripts/check.cjs`，通过后提交到 `main`。目录会自动更新。普通详情页使用 `detail.html?id=资料ID`，不需要另外编写 HTML。

| 字段 | 用途 |
| --- | --- |
| `id` | 唯一的英文短 ID，例如 `circular-motion`；链接发出去后不要改 |
| `title`、`summary` | 资料标题和列表简介 |
| `exam` | 试卷专用对象：`year`（四位考试年份字符串）、`location`（地点短名）、`grade`（年级）、`stage`（阶段）、`subject`（学科） |
| `category`、`tags` | 旧目录兼容字段，可省略；不作为新筛选项。保留的旧标签仍可通过搜索查到。 |
| `dateAdded` | 收录日期，格式 `YYYY-MM-DD` |
| `file` | PDF 在仓库里的相对路径，不加开头的 `/` |
| `description`、`source` | 可选，详情介绍和来源；未填介绍时使用简介 |
| `pages`、`paperSize`、`bytes` | 可选，页数、纸型、大小 |
| `downloadName` | 可选，下载时建议使用的文件名 |
| `page` | 通常不填。只用于保留旧的独立详情页地址，例如 `2021-math/` |
| `editions` | 同一资源的多个 PDF 版本。每个版本填写 `label`、`file`、`pages`、`bytes` 和可选的 `paperSize`、`downloadName`，主 `file` 须在其中。 |

试卷命名为「时间地点年级阶段学科」，中间不加空格，如 `2026海淀高三期中数学`。阶段为「高考」或「高考模拟」时，`grade` 统一为「高三」但标题省略年级，如 `2021北京高考数学`。管理页会自动命名。名称修改只影响显示与建议下载文件名，不需要搬动 PDF 或更改资料编号。

## 本地预览

在仓库根目录运行 `python -m http.server 8000`，再访问 `http://localhost:8000`。搜索、五项筛选、排序和页码会写在网址里，方便复制分享；从详情页返回时会保留它们。每页最多 8 条资料。

详情页可以在新标签页预览，也可以直接下载 PDF。「联系方式」有独立页面 `contact/`，可从顶部导航或页脚进入。该页放置授权公开的个人微信头像与二维码、公众号名称、邮箱和手机号。维护工具在 `admin/`，可通过本地预览地址打开。

旧试卷仍使用 `2021-math/` 下载页，原 PDF 文件与旧地址不变。
