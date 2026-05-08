FROM node:20-alpine
WORKDIR /app

# Copy dependency manifests and install reproducibly
COPY package*.json ./
RUN npm ci

# Copy source code
COPY . .

# Build the app
RUN npm run build

# Use serve to serve static files on port 5173
RUN npm install -g serve
EXPOSE 5173
CMD ["serve", "-s", "dist", "-l", "5173"]
