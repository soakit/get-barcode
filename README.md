# 条码工坊 · 在线条形码生成器

纯前端的在线条码生成器，复刻 [barcode.cnaidc.com 的 Code 128 生成页](https://barcode.cnaidc.com/html/BCGcode128b.php) 的核心功能：选码制、填数据、调尺寸字体颜色、实时预览、导出图片/矢量/PDF、直接打印。所有编码与文件生成都在浏览器里完成，没有后端、不上传数据。

在线使用：<https://blog.fshare.wang/get-barcode/>（GitHub Pages，`soakit.github.io/get-barcode/` 会跳转到该域名）

## 功能

- **实时预览**：输入即出图，画布按整数模块宽度渲染，条码边缘不糊。
- **码制**：Code 128（自动 / A / B / C）、GS1-128（UDI）、Code 39 与扩展、Code 93、Code 11、Codabar、EAN-13、EAN-8、UPC-A、UPC-E、UPC 扩展 2/5 位、ISBN、ITF-14、Interleaved 2 of 5、Standard 2 of 5、MSI，以及二维的 PDF417、DataMatrix（ECC200）与 GS1 DataMatrix（UDI）。
- **尺寸**：模块宽度、条码高度、输出精度（72–1200 dpi）、四边留白（mm），并实时显示毫米 / 像素尺寸；二维条码高度由符号本身决定。
- **文字**：条码号位置（上/下）、字体、字号、对齐、显示或隐藏；批注与条码号比符号宽时画布会自动加宽。
- **外观**：条码色、背景色、旋转 0°/90°/180°/270°。
- **顶部批注**：最多三行文字，每行独立字号、对齐与位置微调。
- **导出**：PNG、JPEG、SVG（矢量）、PDF（300 dpi 以上无损位图）、GIF（双色）。
- **打印**：按实际毫米尺寸打印，不等比缩放。
- **参数记忆**：设置保存在 localStorage，下次打开自动恢复。

## 支持的码制与规则

| 码制 | 输入规则 |
| --- | --- |
| Code 128 | 任意 ASCII 字符，自动在 A/B/C 码集间切换，符号数最少 |
| Code 128 A/B/C | 强制单一码集；C 码集只接受偶数位数字 |
| GS1-128 | 用括号写应用标识符，如 `(01)12345678901231(10)ABC123`，`(AI)` 编码为 FNC1 |
| Code 39 / 扩展 | 基础版限 0-9、A-Z 与 `- . 空格 $ / + %`；扩展版支持全部 ASCII |
| Code 93 | 大写字母、数字与 `- . 空格 $ / + %` |
| Code 11 | 数字与 `-`，按数据长度自动补 1 或 2 位校验符 |
| Codabar | 数字与 `- $ : / . +`，首尾自动补 A |
| EAN-13 / EAN-8 / UPC-A | 缺校验位时自动补全，校验位错误时按规则更正并提示 |
| UPC-E | 接受 6 / 7 / 8 位，自动展开为 UPC-A 计算校验位 |
| UPC 扩展 2 / 5 位 | 固定位数，按 EAN 附加码规则选择 L/G 奇偶校验组 |
| ISBN | 支持 10 位 ISBN-10 或 13 位 ISBN-13，统一编码为 EAN-13 |
| ITF-14 | 13 位自动补校验位，带标准保护框 |
| ITF (I25) | 仅数字，奇数位自动补 0 |
| Standard 2 of 5 | 工业 2 of 5，仅数字 |
| MSI | 仅数字，按原样编码（不附加校验位） |
| PDF417 | 文本 / 数字 / 字节三种压缩自动切换，容错等级 L0–L8 可选 |
| DataMatrix | ECC200 ASCII 编码，自动选择最小方形符号；非 ASCII 按 UTF-8 字节编码 |
| GS1 DataMatrix | 括号写应用标识符，`(AI)` 编码为 FNC1 |

## 本地运行

不需要构建步骤，任意静态服务器即可：

```bash
python3 -m http.server 4173
```

然后打开 <http://localhost:4173>。

## 目录结构

```
index.html            页面结构
styles.css            设计系统与版式
js/encoders.js        一维码编码器（输出模块位串）
js/encoders-2d.js     PDF417 / DataMatrix（输出二维模块矩阵）
js/render.js          版面计算 + Canvas / SVG 渲染
js/export.js          PNG / JPEG / SVG / PDF / GIF 导出与打印
js/app.js             表单状态、实时预览、本地存储
test/verify.js        编码器自检（node test/verify.js）
test/scan.html        扫码自检：用 zxing-js 解码实际渲染出的图
```

## 实现要点

- **尺寸语义**：`模块宽度` 是 300 dpi 下每个模块的像素数，`输出精度` 只等比缩放输出的像素密度，所以打印出来的毫米尺寸不随 dpi 变化。一维码高度 = 高度系数 × 模块宽度，与参考站点一致；二维条码高度由符号行列决定。
- **Code 128**：用动态规划在 A/B/C 三个码集里求符号数最少的路径，同分时优先 B 码集；GS1-128 的 FNC1 参与同一套 DP。
- **PDF417**：高层面按 13 位数字串走 Numeric、可打印 ASCII 走 Text（三个子模式）、其余走 Byte 压缩；纠错在 GF(929) 上按生成多项式做 LFSR 除法；每行按 `行号 % 3` 选簇，左右行指示符按 ISO/IEC 15438 公式生成。929 × 3 个码字图案沿用 ZXing 的符号表。
- **DataMatrix**：ECC200 ASCII 编码（数字成对压缩、扩展字符用 235 上移），按容量选最小方形符号，GF(256) 上做 Reed-Solomon（大符号按块交织），再按 utah 排布写入数据区，最后加 L 形定位符与时钟轨。
- **PDF**：把画布像素做 Flate 压缩后作为图像对象嵌入，页面尺寸按 dpi 换算成点，中文批注也能正常输出；浏览器不支持 `CompressionStream` 时退回 zlib stored 块。
- **GIF**：自带双色 LZW 编码器，码长加宽时机与主流解码器一致，`test/verify.js` 里做了完整的往返解码比对。

## 测试

```bash
node test/verify.js
```

覆盖各码制的模块数、起止符、校验位、二维符号结构，以及 GIF 的 LZW 往返一致性。

浏览器扫码自检：启动本地静态服务后打开 `test/scan.html`，页面会用 zxing-js 解码自己渲染出的条码，逐条比对解码结果（需要能访问 unpkg 上的 zxing）。

## 已知限制

- DataMatrix 支持到 132 × 132 方形符号（1304 个数据码字）；144 × 144 与矩形符号未实现。
- MSI 不做校验位计算，输入几位就编码几位。
- PDF417 的中文按 UTF-8 字节编码，部分老式扫描器需手动切到 UTF-8。
- GIF 为双色阈值输出，文字边缘不做抗锯齿。
- PDF 内嵌高精度位图而非矢量路径，打印质量足够，但文件比纯矢量略大。
- 未实现原站的批量生成、会员下载与模板功能。

## 部署

站点是纯静态文件，放在仓库根目录，GitHub Pages 直接以 `main` 分支根目录发布即可，无需构建。
