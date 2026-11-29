import zipfile, os, sys
z = zipfile.ZipFile(sys.argv[1]); n = 0
for i in z.infolist():
    if i.is_dir(): continue
    os.makedirs(os.path.dirname(i.filename), exist_ok=True); open(i.filename, 'wb').write(z.read(i)); n += 1
print('escritos', n)
