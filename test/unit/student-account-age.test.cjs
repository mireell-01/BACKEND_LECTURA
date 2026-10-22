const { test } = require('node:test');
const assert = require('node:assert/strict');
const { plainToInstance } = require('class-transformer');
const { validate } = require('class-validator');
const {
  StudentAccountUseCases,
} = require('../../dist/modules/iam/application/use-cases/student-account.use-cases');
const { StudentAccountRegisterDto } = require('../../dist/modules/iam/interface/http/dto/iam.dto');

function createUseCases() {
  const created = [];
  const repository = {
    studentByUsername: async () => null,
    createStudentAccount: async (account) => created.push(account),
  };
  const useCases = new StudentAccountUseCases(
    { run: (work) => work(repository) },
    { hash: async () => 'hash', id: () => 'student-id' },
    {},
  );
  return { useCases, created };
}

for (const edad of [6, 12]) {
  test(`el registro acepta la edad ${edad}`, async () => {
    const { useCases, created } = createUseCases();
    await useCases.register({ usuario: `lector${edad}`, password: 'clave-segura', edad });
    assert.equal(created.length, 1);
    assert.equal(created[0].edadRegistro, edad);
  });
}

for (const edad of [5, 13]) {
  test(`el registro rechaza la edad ${edad} antes de guardar`, async () => {
    const { useCases, created } = createUseCases();
    await assert.rejects(
      useCases.register({ usuario: `lector${edad}`, password: 'clave-segura', edad }),
      (error) => error.code === 'DATOS_INVALIDOS' && error.status === 400,
    );
    assert.equal(created.length, 0);
  });
}

for (const edad of [6, 12]) {
  test(`el DTO HTTP de NestJS acepta la edad ${edad}`, async () => {
    const input = plainToInstance(StudentAccountRegisterDto, {
      usuario: 'lector_demo',
      password: 'clave-segura',
      edad,
    });
    assert.deepEqual(await validate(input), []);
  });
}

for (const edad of [5, 13]) {
  test(`el DTO HTTP de NestJS rechaza la edad ${edad}`, async () => {
    const input = plainToInstance(StudentAccountRegisterDto, {
      usuario: 'lector_demo',
      password: 'clave-segura',
      edad,
    });
    const errors = await validate(input);
    assert.ok(errors.some((error) => error.property === 'edad'));
  });
}
