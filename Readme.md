
# 三年级复习小助手

这是一个帮助三年级学生复习的知识点助记小应用。

## 功能

1. **填空题模式**：自动将 PDF 中的知识点转化为填空题。
2. **实时计时**：记录答题用时。
3. **自动判卷**：提交后显示正确/错误答案，并给出正确参考。
4. **查看原文**：随时可以点击顶部链接查看原始 PDF 复习资料。

## 开发与运行

1. 安装依赖：
   ```bash
   npm install
   ```

2. (可选) 重新生成题目数据：
   如果你修改了 PDF 或想要调整题目生成逻辑，可以运行：
   ```bash
   npm run extract-questions  # 提取文本
   npm run extract-questions && node scripts/generate-questions.js # 生成题目
   ```
   *注意：目前题目已生成在 `src/data/questions.json` 中。*

3. 启动应用：
   ```bash
   npm run dev
   ```

4. 构建生产版本：
   ```bash
   npm run build
   ```

## 部署 (Nginx)

1. **打包项目**：
   在本地运行构建命令，生成静态文件：
   ```bash
   npm run build
   ```
   构建完成后，会在项目根目录生成 `dist` 文件夹，里面包含了所有需要部署的静态资源（HTML, CSS, JS, PDF等）。

2. **上传文件**：
   将 `dist` 文件夹中的所有内容上传到服务器的目标目录，例如 `/var/www/exam-studio`。

3. **配置 Nginx**：
   编辑 Nginx 配置文件（通常位于 `/etc/nginx/sites-available/default` 或 `/etc/nginx/conf.d/exam.conf`），添加如下配置：

   ```nginx
   server {
       listen 80;
       server_name your_domain.com; # 替换为你的域名或 IP 地址

       # 指向上传的 dist 目录
       root /var/www/exam-studio;
       index index.html;

       # 开启 gzip 压缩（可选，推荐）
       gzip on;
       gzip_min_length 1k;
       gzip_comp_level 6;
       gzip_types text/plain application/javascript application/x-javascript text/css application/xml text/javascript application/x-httpd-php image/jpeg image/gif image/png;
       gzip_vary on;

       location / {
           # 处理 SPA 路由刷新 404 问题
           try_files $uri $uri/ /index.html;
       }

       # 缓存静态资源（可选）
       location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|pdf)$ {
           expires 30d;
           add_header Cache-Control "public, no-transform";
       }
   }
   ```

4. **重启 Nginx**：
   ```bash
   sudo nginx -t  # 检查配置语法
   sudo systemctl reload nginx # 重载配置
   ```

## 常见问题 (Troubleshooting)

### Nginx 500 Error: rewrite or internal redirection cycle

**现象**：
访问网站返回 500 Internal Server Error，查看 Nginx 错误日志显示：
`rewrite or internal redirection cycle while internally redirecting to "/index.html"`

**原因**：
Nginx 无法在 `root` 指定的目录下找到 `index.html` 文件。
当 `try_files` 尝试重定向到 `/index.html` 时，如果该文件不存在，Nginx 会再次尝试查找它，从而导致无限循环重定向。

**解决方法**：
1. **检查目录路径**：确保 `root` 指令指向的路径完全正确。
2. **检查文件层级**：
   * 如果你上传的是 `dist` **文件夹本身**，那么服务器上的结构可能是 `/var/www/exam-studio/dist/index.html`。
   * 此时，你需要将 Nginx 配置修改为：`root /var/www/exam-studio/dist;`
   * 或者，将 `dist` 文件夹内的**所有内容**移动到 `/var/www/exam-studio/` 根目录下。
3. **检查权限**：确保 Nginx 用户（通常是 `www-data` 或 `nginx`）有权限读取该目录和文件。
   ```bash
   ls -la /var/www/exam-studio
   # 确保 index.html 存在
   ```

## 目录结构

- `public/`: 存放静态资源（如 PDF）。
- `scripts/`: 存放数据处理脚本。
- `src/data/`: 存放提取的文本和生成的题目 JSON。
- `src/App.jsx`: 主应用逻辑。
