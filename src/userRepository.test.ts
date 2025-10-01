import fc from 'fast-check';
import { UpdateUserDto, UserRepository } from './userRepository';

// Arbitraries (generators) for property-based testing
const userDtoArbitrary = fc.record({
    name: fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
    email: fc.emailAddress(),
    age: fc.integer({ min: 0, max: 150 }),
});

const updateDtoArbitrary = fc.record({
    name: fc.option(fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0)),
    email: fc.option(fc.emailAddress()),
    age: fc.option(fc.integer({ min: 0, max: 150 })),
});

// ============================================================================
// PROPERTY-BASED TESTS
// ============================================================================

console.log('Running Property-Based Tests...\n');

// Test 1: CREATE - Created user should have all fields populated
console.log('Test 1: CREATE - User creation properties');
fc.assert(
    fc.property(userDtoArbitrary, (dto) => {
        const repo = new UserRepository();
        const user = repo.create(dto);

        // Properties that should always hold:
        // 1. User should have an ID
        if (!user.id || user.id.length === 0) {
            throw new Error('User must have an ID');
        }

        // 2. User data should match input
        if (user.name !== dto.name) {
            throw new Error('Name should match input');
        }
        if (user.email !== dto.email) {
            throw new Error('Email should match input');
        }
        if (user.age !== dto.age) {
            throw new Error('Age should match input');
        }

        // 3. Timestamps should be set
        if (!(user.createdAt instanceof Date)) {
            throw new Error('createdAt should be a Date');
        }
        if (!(user.updatedAt instanceof Date)) {
            throw new Error('updatedAt should be a Date');
        }

        // 4. Created user should be retrievable
        const retrieved = repo.read(user.id);
        if (!retrieved || retrieved.id !== user.id) {
            throw new Error('Created user should be retrievable');
        }

        return true;
    }),
    { numRuns: 100 }
);
console.log('✅ CREATE properties verified\n');

// Test 2: READ - Reading should be idempotent and return same data
console.log('Test 2: READ - Idempotency');
fc.assert(
    fc.property(userDtoArbitrary, (dto) => {
        const repo = new UserRepository();
        const created = repo.create(dto);

        // Properties:
        // 1. Multiple reads should return equivalent data
        const read1 = repo.read(created.id);
        const read2 = repo.read(created.id);

        if (!read1 || !read2) {
            throw new Error('User should be readable');
        }

        if (JSON.stringify(read1) !== JSON.stringify(read2)) {
            throw new Error('Multiple reads should return same data');
        }

        // 2. Reading non-existent ID should return null
        const nonExistent = repo.read('non_existent_id');
        if (nonExistent !== null) {
            throw new Error('Reading non-existent user should return null');
        }

        return true;
    }),
    { numRuns: 100 }
);
console.log('✅ READ properties verified\n');

// Test 3: UPDATE - Updates should preserve unchanged fields
console.log('Test 3: UPDATE - Field preservation');
fc.assert(
    fc.property(userDtoArbitrary, updateDtoArbitrary, (createDto, updateDto) => {
        const repo = new UserRepository();
        const created = repo.create(createDto);
        const originalCreatedAt = created.createdAt;

        // Build actual update DTO filtering out null values
        const actualUpdate: UpdateUserDto = {};
        if (updateDto.name !== null && updateDto.name !== undefined) {
            actualUpdate.name = updateDto.name;
        }
        if (updateDto.email !== null && updateDto.email !== undefined) {
            actualUpdate.email = updateDto.email;
        }
        if (updateDto.age !== null && updateDto.age !== undefined) {
            actualUpdate.age = updateDto.age;
        }

        // Skip test if no fields to update
        const hasUpdate = Object.keys(actualUpdate).length > 0;
        if (!hasUpdate) return true;

        const updated = repo.update(created.id, actualUpdate);

        if (!updated) {
            throw new Error('Update should succeed for existing user');
        }

        // Properties:
        // 1. ID should never change
        if (updated.id !== created.id) {
            throw new Error('User ID should not change on update');
        }

        // 2. createdAt should never change
        if (updated.createdAt.getTime() !== originalCreatedAt.getTime()) {
            throw new Error('createdAt should not change on update');
        }

        // 3. updatedAt should be >= original (may be same if update is instant)
        if (updated.updatedAt.getTime() < created.updatedAt.getTime()) {
            throw new Error('updatedAt should not go backwards');
        }

        // 4. Updated fields should reflect new values
        if (actualUpdate.name && updated.name !== actualUpdate.name) {
            throw new Error('Updated name should match input');
        }
        if (actualUpdate.email && updated.email !== actualUpdate.email) {
            throw new Error('Updated email should match input');
        }
        if (actualUpdate.age !== undefined && updated.age !== actualUpdate.age) {
            throw new Error('Updated age should match input');
        }

        // 5. Non-updated fields should remain unchanged
        if (!actualUpdate.name && updated.name !== created.name) {
            throw new Error('Unchanged field should remain the same');
        }

        return true;
    }),
    { numRuns: 100 }
);
console.log('✅ UPDATE properties verified\n');

// Test 4: DELETE - Deletion should make user unreadable
console.log('Test 4: DELETE - Complete removal');
fc.assert(
    fc.property(userDtoArbitrary, (dto) => {
        const repo = new UserRepository();
        const created = repo.create(dto);

        // Properties:
        // 1. Deleting existing user should return true
        const deleted = repo.delete(created.id);
        if (!deleted) {
            throw new Error('Deleting existing user should return true');
        }

        // 2. Deleted user should not be readable
        const read = repo.read(created.id);
        if (read !== null) {
            throw new Error('Deleted user should not be readable');
        }

        // 3. Deleting non-existent user should return false
        const deletedAgain = repo.delete(created.id);
        if (deletedAgain) {
            throw new Error('Deleting non-existent user should return false');
        }

        return true;
    }),
    { numRuns: 100 }
);
console.log('✅ DELETE properties verified\n');

// Bonus Test: CRUD Sequence - Operations should be composable
console.log('Test 5: CRUD sequence composability');
fc.assert(
    fc.property(
        fc.array(userDtoArbitrary, { minLength: 1, maxLength: 5 }),
        (dtos) => {
            const repo = new UserRepository();
            const ids: string[] = [];

            // Create multiple users
            for (const dto of dtos) {
                try {
                    const user = repo.create(dto);
                    ids.push(user.id);
                } catch (e) {
                    // Skip if duplicate email
                    continue;
                }
            }

            // All created users should be readable
            for (const id of ids) {
                const user = repo.read(id);
                if (!user) {
                    throw new Error('All created users should be readable');
                }
            }

            // Delete all users
            for (const id of ids) {
                repo.delete(id);
            }

            // No users should be readable after deletion
            for (const id of ids) {
                const user = repo.read(id);
                if (user !== null) {
                    throw new Error('Deleted users should not be readable');
                }
            }

            return true;
        }
    ),
    { numRuns: 50 }
);
console.log('✅ CRUD sequence properties verified\n\n');
console.log('----------------------------------------------');
console.log('✅ All property-based tests passed');