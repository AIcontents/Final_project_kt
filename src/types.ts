export interface User {
  username: string;
  passwordHash: string;
}

export interface Session {
  token: string;
  username: string;
  createdAt: string;
}

export interface Message {
  id: number;
  author: string;
  text: string;
  createdAt: string;
}

export interface DatabaseState {
  users: User[];
  sessions: Session[];
  messages: Message[];
  logs: string[];
}

export interface SourceFile {
  name: string;
  path: string;
  language: string;
  content: string;
}
