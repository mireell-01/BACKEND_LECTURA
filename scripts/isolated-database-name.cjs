function isIsolatedDatabaseName(name) {
  return (
    typeof name === 'string' && /^bd_lectura_(?:(?:mod[23]|iam)_)?test_[a-zA-Z0-9_]+$/.test(name)
  );
}
module.exports = { isIsolatedDatabaseName };
