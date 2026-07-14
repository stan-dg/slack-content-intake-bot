# Long-running Slack Socket Mode service (not serverless). Runs on any container
# platform — Fly, Render, Railway, ECS, a plain VM, or your own Kubernetes.
FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Runs from source via tsx; JSON assets in src/hooklab are read at runtime.
CMD ["npm", "start"]
