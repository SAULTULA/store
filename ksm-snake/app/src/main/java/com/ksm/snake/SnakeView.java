package com.ksm.snake;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Point;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;
import android.os.Vibrator;
import android.os.VibrationEffect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.util.ArrayList;
import java.util.Random;
import java.util.Timer;
import java.util.TimerTask;

public class SnakeView extends View {

    private final ArrayList<Point> snake = new ArrayList<>();
    private Point food;
    private int direction = 0; // 0: Right, 1: Down, 2: Left, 3: Up
    private int nextDirection = 0;
    
    private int gridSize;
    private int cols = 20;
    private int rows;
    
    private enum State { READY, PLAYING, GAME_OVER }
    private State currentState = State.READY;
    
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Random random = new Random();
    private int score = 0;
    private final Vibrator vibrator;
    
    // Control de Swipe
    private float initX, initY;

    public SnakeView(Context context) {
        super(context);
        vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        initGame();

        new Timer().scheduleAtFixedRate(new TimerTask() {
            @Override
            public void run() {
                if (currentState == State.PLAYING) {
                    direction = nextDirection;
                    update();
                    postInvalidate();
                }
            }
        }, 0, 150);
    }

    private void initGame() {
        snake.clear();
        snake.add(new Point(5, 10)); 
        snake.add(new Point(4, 10));
        snake.add(new Point(3, 10));
        spawnFood();
        score = 0;
        direction = 0;
        nextDirection = 0;
        currentState = State.READY;

        // Retraso de 2 segundos para empezar
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (currentState == State.READY) {
                currentState = State.PLAYING;
            }
        }, 2000);
    }

    private void spawnFood() {
        food = new Point(random.nextInt(cols), random.nextInt(rows > 0 ? rows : 30));
    }

    private void update() {
        Point head = snake.get(0);
        Point newHead = new Point(head.x, head.y);

        if (direction == 0) newHead.x++;
        if (direction == 1) newHead.y++;
        if (direction == 2) newHead.x--;
        if (direction == 3) newHead.y--;

        // Colisiones
        if (newHead.x < 0 || newHead.x >= cols || newHead.y < 0 || newHead.y >= rows) {
            currentState = State.GAME_OVER;
            return;
        }
        for (Point p : snake) {
            if (p.x == newHead.x && p.y == newHead.y) {
                currentState = State.GAME_OVER;
                return;
            }
        }

        snake.add(0, newHead);

        if (newHead.x == food.x && newHead.y == food.y) {
            score++;
            vibrate();
            spawnFood();
        } else {
            snake.remove(snake.size() - 1);
        }
    }

    private void vibrate() {
        if (vibrator == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createOneShot(50, VibrationEffect.DEFAULT_AMPLITUDE));
        } else {
            vibrator.vibrate(50);
        }
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        
        // Calcular dimensiones si no están listas
        if (gridSize == 0) {
            gridSize = getWidth() / cols;
            rows = getHeight() / gridSize;
            spawnFood(); // Re-spawn para asegurar que esté en rango
        }

        // Fondo Estilo Retro/Neón
        canvas.drawColor(Color.parseColor("#0F172A")); // Azul muy oscuro
        
        // Dibujar Cuadrícula sutil
        paint.setColor(Color.parseColor("#1E293B"));
        paint.setStrokeWidth(1);
        for (int i = 0; i <= cols; i++) canvas.drawLine(i * gridSize, 0, i * gridSize, getHeight(), paint);
        for (int i = 0; i <= rows; i++) canvas.drawLine(0, i * gridSize, getWidth(), i * gridSize, paint);

        // Dibujar Comida (Cereza/Manzana Brillante)
        paint.setColor(Color.parseColor("#FB7185")); // Rosa/Rojo Neón
        paint.setShadowLayer(20, 0, 0, Color.parseColor("#FB7185"));
        canvas.drawCircle(food.x * gridSize + gridSize/2f, food.y * gridSize + gridSize/2f, gridSize/2.5f, paint);
        paint.clearShadowLayer();

        // Dibujar Serpiente
        for (int i = 0; i < snake.size(); i++) {
            Point p = snake.get(i);
            RectF rect = new RectF(p.x * gridSize + 2, p.y * gridSize + 2, 
                                 (p.x + 1) * gridSize - 2, (p.y + 1) * gridSize - 2);
            
            if (i == 0) {
                // Cabeza con Ojos
                paint.setColor(Color.parseColor("#2DD4BF")); // Esmeralda Neón
                canvas.drawRoundRect(rect, 15, 15, paint);
                
                // Ojos
                paint.setColor(Color.BLACK);
                float eyeSize = gridSize / 6f;
                if (direction == 0 || direction == 2) { // Horizontal
                    canvas.drawCircle(rect.centerX(), rect.centerY() - eyeSize*1.5f, eyeSize, paint);
                    canvas.drawCircle(rect.centerX(), rect.centerY() + eyeSize*1.5f, eyeSize, paint);
                } else { // Vertical
                    canvas.drawCircle(rect.centerX() - eyeSize*1.5f, rect.centerY(), eyeSize, paint);
                    canvas.drawCircle(rect.centerX() + eyeSize*1.5f, rect.centerY(), eyeSize, paint);
                }
            } else {
                // Cuerpo con gradiente visual
                int alpha = Math.max(100, 255 - (i * 5));
                paint.setColor(Color.parseColor("#2DD4BF"));
                paint.setAlpha(alpha);
                canvas.drawRoundRect(rect, 10, 10, paint);
            }
        }
        paint.setAlpha(255);

        // Score UI
        paint.setColor(Color.WHITE);
        paint.setTextSize(gridSize * 1.5f);
        paint.setFakeBoldText(true);
        canvas.drawText("" + score, 50, gridSize * 2f, paint);

        if (currentState == State.GAME_OVER) {
            paint.setColor(Color.parseColor("#CC000000"));
            canvas.drawRect(0, 0, getWidth(), getHeight(), paint);
            
            paint.setColor(Color.WHITE);
            paint.setTextSize(100);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText("GAME OVER", getWidth()/2f, getHeight()/2f, paint);
            
            paint.setTextSize(50);
            canvas.drawText("Desliza para reintentar", getWidth()/2f, getHeight()/2f + 100, paint);
        } else if (currentState == State.READY) {
            paint.setColor(Color.parseColor("#88000000"));
            canvas.drawRect(0, 0, getWidth(), getHeight(), paint);
            
            paint.setColor(Color.WHITE);
            paint.setTextSize(120);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText("¡LISTO!", getWidth()/2f, getHeight()/2f, paint);
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        switch (event.getAction()) {
            case MotionEvent.ACTION_DOWN:
                initX = event.getX();
                initY = event.getY();
                if (currentState == State.GAME_OVER) initGame();
                return true;
            case MotionEvent.ACTION_UP:
                float deltaX = event.getX() - initX;
                float deltaY = event.getY() - initY;

                if (Math.abs(deltaX) > Math.abs(deltaY)) {
                    if (Math.abs(deltaX) > 50) {
                        if (deltaX > 0 && direction != 2) nextDirection = 0; // Derecha
                        else if (deltaX < 0 && direction != 0) nextDirection = 2; // Izquierda
                    }
                } else {
                    if (Math.abs(deltaY) > 50) {
                        if (deltaY > 0 && direction != 3) nextDirection = 1; // Abajo
                        else if (deltaY < 0 && direction != 1) nextDirection = 3; // Arriba
                    }
                }
                return true;
        }
        return super.onTouchEvent(event);
    }
}
