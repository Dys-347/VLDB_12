package com.maxv.wrj;

import com.maxv.wrj.config.WrjProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(WrjProperties.class)
public class WrjUavBackendApplication {
    public static void main(String[] args) {
        SpringApplication.run(WrjUavBackendApplication.class, args);
    }
}
