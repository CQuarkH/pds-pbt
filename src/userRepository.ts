export interface User {
    id: string;
    name: string;
    email: string;
    age: number;
    createdAt: Date;
    updatedAt: Date;
}

export type CreateUserDto = Omit<User, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateUserDto = Partial<CreateUserDto>;

export class UserRepository {
    private users: Map<string, User> = new Map();
    private idCounter = 0;

    create(dto: CreateUserDto): User {
        if (!dto.name || dto.name.trim().length === 0) {
            throw new Error('Name is required');
        }
        if (!dto.email || !this.isValidEmail(dto.email)) {
            throw new Error('Valid email is required');
        }
        if (dto.age < 0 || dto.age > 150) {
            throw new Error('Age must be between 0 and 150');
        }
        if (Array.from(this.users.values()).some(u => u.email === dto.email)) {
            throw new Error('Email already exists');
        }

        const id = `user_${++this.idCounter}`;
        const now = new Date();
        const user: User = {
            id,
            name: dto.name,
            email: dto.email,
            age: dto.age,
            createdAt: now,
            updatedAt: now,
        };

        this.users.set(id, user);
        return { ...user };
    }

    read(id: string): User | null {
        const user = this.users.get(id);
        return user ? { ...user } : null;
    }

    update(id: string, dto: UpdateUserDto): User | null {
        const user = this.users.get(id);
        if (!user) return null;

        if (dto.name !== undefined && dto.name.trim().length === 0) {
            throw new Error('Name cannot be empty');
        }
        if (dto.email !== undefined && !this.isValidEmail(dto.email)) {
            throw new Error('Invalid email format');
        }
        if (dto.age !== undefined && (dto.age < 0 || dto.age > 150)) {
            throw new Error('Age must be between 0 and 150');
        }
        if (dto.email && dto.email !== user.email) {
            if (Array.from(this.users.values()).some(u => u.email === dto.email)) {
                throw new Error('Email already exists');
            }
        }

        const updated: User = {
            ...user,
            ...(dto.name && { name: dto.name }),
            ...(dto.email && { email: dto.email }),
            ...(dto.age !== undefined && { age: dto.age }),
            updatedAt: new Date(),
        };

        this.users.set(id, updated);
        return { ...updated };
    }

    delete(id: string): boolean {
        return this.users.delete(id);
    }

    clear(): void {
        this.users.clear();
        this.idCounter = 0;
    }

    private isValidEmail(email: string): boolean {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }
}