from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0002_comppago_archivo'),
    ]

    operations = [
        migrations.CreateModel(
            name='FacturaXmlPendiente',
            fields=[
                ('num', models.AutoField(primary_key=True, serialize=False)),
                ('remitente', models.CharField(max_length=255)),
                ('asunto', models.CharField(blank=True, max_length=255, null=True)),
                ('fecha_recepcion', models.DateTimeField()),
                ('motivo_error', models.CharField(db_column='motivo_error', max_length=500)),
                ('xml', models.BinaryField()),
                ('estado', models.CharField(default='pendiente', max_length=20)),
            ],
            options={
                'db_table': 'factura_xml_pendiente',
            },
        ),
    ]
