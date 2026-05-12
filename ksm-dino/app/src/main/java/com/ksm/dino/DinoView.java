package com.ksm.dino;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.MotionEvent;
import android.view.View;
import android.content.SharedPreferences;
import java.util.ArrayList;
import java.util.Random;
import java.util.Timer;
import java.util.TimerTask;

public class DinoView extends View {

    private float dinoY, velocityY;
    private final float gravity = 2.5f;
    private final float jumpStrength = -45f;
    private boolean isJumping = false;
    
    private final ArrayList<Obstacle> obstacles = new ArrayList<>();
    private final ArrayList<Cloud> clouds = new ArrayList<>();
    private int score = 0;
    private int highScore = 0;
    private boolean gameOver = false;
    
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Random random = new Random();
    private final Vibrator vibrator;
    private final Bitmap dinoBitmap;
    private final Bitmap cactusBitmap;
    private final Bitmap barrelBitmap;
    private final SharedPreferences prefs;
    
    private int speed = 20;
    private int groundY;

    public DinoView(Context context) {
        super(context);
        vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        dinoBitmap = BitmapFactory.decodeResource(getResources(), R.drawable.dinor);
        cactusBitmap = BitmapFactory.decodeResource(getResources(), R.drawable.cactus);
        barrelBitmap = BitmapFactory.decodeResource(getResources(), R.drawable.barre);
        prefs = context.getSharedPreferences("DinoPrefs", Context.MODE_PRIVATE);
        highScore = prefs.getInt("highScore", 0);
        initGame();

        new Timer().scheduleAtFixedRate(new TimerTask() {
            @Override
            public void run() {
                if (!gameOver) {
                    update();
                    postInvalidate();
                }
            }
        }, 0, 30);
    }

    private void initGame() {
        dinoY = 0;
        velocityY = 0;
        isJumping = false;
        obstacles.clear();
        score = 0;
        gameOver = false;
        speed = 20;
    }

    private void update() {
        // Generar nubes
        if (random.nextInt(100) < 2) {
            clouds.add(new Cloud(getWidth(), 100 + random.nextInt(300)));
        }

        for (int i = 0; i < clouds.size(); i++) {
            Cloud c = clouds.get(i);
            c.x -= speed / 4f; // Más lento
            if (c.x < -300) {
                clouds.remove(i);
                i--;
            }
        }

        // Gravedad
        velocityY += gravity;
        dinoY += velocityY;

        if (dinoY >= groundY) {
            dinoY = groundY;
            velocityY = 0;
            isJumping = false;
        }

        // Generar obstáculos
        if (random.nextInt(100) < 3 && (obstacles.isEmpty() || obstacles.get(obstacles.size()-1).x < getWidth() - 600)) {
            obstacles.add(new Obstacle(getWidth(), groundY));
        }

        // Mover obstáculos y colisiones
        for (int i = 0; i < obstacles.size(); i++) {
            Obstacle o = obstacles.get(i);
            o.x -= speed;

            // Colisión
            RectF dinoRect = new RectF(100, dinoY - 100, 200, dinoY);
            RectF obsRect = new RectF(o.x, o.y - o.height, o.x + o.width, o.y);

            if (RectF.intersects(dinoRect, obsRect)) {
                gameOver = true;
                vibrate(200);
            }

            if (o.x < -200) {
                obstacles.remove(i);
                score++;
                if (score > highScore) {
                    highScore = score;
                    prefs.edit().putInt("highScore", highScore).apply();
                }
                if (score % 10 == 0) speed += 2; // Aumentar dificultad
            }
        }
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        groundY = getHeight() - 200;

        // Fondo Estilo Desierto Neón
        canvas.drawColor(Color.parseColor("#0F172A"));

        // Dibujar Suelo
        paint.setColor(Color.parseColor("#1E293B"));
        canvas.drawRect(0, groundY, getWidth(), getHeight(), paint);

        // Dibujar Nubes (Fondo)
        paint.setColor(Color.parseColor("#334155"));
        for (Cloud c : clouds) {
            canvas.drawCircle(c.x, c.y, 35, paint);
            canvas.drawCircle(c.x + 30, c.y - 15, 40, paint);
            canvas.drawCircle(c.x + 65, c.y, 35, paint);
        }

        // Dibujar Dino (Imagen Real)
        RectF dinoRect = new RectF(100, dinoY - 150, 250, dinoY); 
        if (dinoBitmap != null) {
            canvas.drawBitmap(dinoBitmap, null, dinoRect, null);
        } else {
            // Fallback por si la imagen falla
            paint.setColor(Color.parseColor("#2DD4BF"));
            canvas.drawRoundRect(dinoRect, 15, 15, paint);
        }
        
        // Dibujar Obstáculos (Imágenes)
        for (Obstacle o : obstacles) {
            RectF obsRect = new RectF(o.x, o.y - o.height, o.x + o.width, o.y);
            Bitmap b = o.type == Obstacle.TYPE_BARREL ? barrelBitmap : cactusBitmap;
            
            if (b != null) {
                canvas.drawBitmap(b, null, obsRect, null);
            } else {
                paint.setColor(o.type == Obstacle.TYPE_BARREL ? Color.parseColor("#F59E0B") : Color.parseColor("#FB7185"));
                canvas.drawRoundRect(obsRect, 10, 10, paint);
            }
        }

        // UI
        paint.setColor(Color.WHITE);
        paint.setTextSize(60);
        paint.setFakeBoldText(true);
        canvas.drawText("Score: " + score, 50, 100, paint);
        
        paint.setColor(Color.parseColor("#FB7185")); // Color neón para el récord
        canvas.drawText("HI: " + highScore, getWidth() - 300, 100, paint);

        if (gameOver) {
            paint.setColor(Color.parseColor("#CC000000"));
            canvas.drawRect(0, 0, getWidth(), getHeight(), paint);
            paint.setColor(Color.WHITE);
            paint.setTextSize(120);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText("GAME OVER", getWidth()/2f, getHeight()/2f, paint);
            paint.setTextSize(60);
            canvas.drawText("Toca para reintentar", getWidth()/2f, getHeight()/2f + 120, paint);
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_DOWN) {
            if (gameOver) {
                initGame();
            } else if (!isJumping) {
                velocityY = jumpStrength;
                isJumping = true;
                vibrate(30);
            }
        }
        return true;
    }

    private void vibrate(int ms) {
        if (vibrator == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
        } else {
            vibrator.vibrate(ms);
        }
    }

    private static class Cloud {
        float x, y;
        Cloud(float x, float y) {
            this.x = x;
            this.y = y;
        }
    }

    private static class Obstacle {
        static final int TYPE_CACTUS = 0;
        static final int TYPE_BARREL = 1;
        
        float x, y, width, height;
        int type;

        Obstacle(float x, float y) {
            this.x = x;
            this.y = y;
            Random r = new Random();
            // 20% probabilidad de que sea un barril
            this.type = r.nextInt(10) < 2 ? TYPE_BARREL : TYPE_CACTUS;
            
            if (this.type == TYPE_BARREL) {
                this.width = 120;
                this.height = 120;
            } else {
                this.width = 60 + r.nextInt(60);
                this.height = 80 + r.nextInt(120);
            }
        }
    }
}
