from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='comppago',
            name='archivo',
            field=models.BinaryField(db_column='archivo', default=b''),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name='comppago',
            name='archivo_tipo',
            field=models.CharField(db_column='archivo_tipo', default='application/octet-stream', max_length=100),
            preserve_default=False,
        ),
    ]
